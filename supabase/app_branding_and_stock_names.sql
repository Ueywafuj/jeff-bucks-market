-- Run once after user_admin_and_profiles.sql.
-- Overall admins can rename the app labels and display labels for built-in roles.
-- Internal role IDs, permissions, asset IDs, and existing balances do not change.

create table if not exists public.app_settings (
  setting_key text primary key check (setting_key in (
    'brand_name','brand_tagline','brand_mark','currency_name','currency_symbol','market_index_name',
    'stock_name_singular','stock_name_plural',
    'role_label_student','role_label_teacher','role_label_admin','role_label_superadmin'
  )),
  setting_value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(user_id) on delete set null
);

-- Keep reruns compatible if an earlier version of this migration was applied.
alter table public.app_settings drop constraint if exists app_settings_setting_key_check;
alter table public.app_settings add constraint app_settings_setting_key_check
  check (setting_key in (
    'brand_name','brand_tagline','brand_mark','currency_name','currency_symbol','market_index_name',
    'stock_name_singular','stock_name_plural',
    'role_label_student','role_label_teacher','role_label_admin','role_label_superadmin'
  ));

insert into public.app_settings(setting_key,setting_value) values
  ('brand_name','Jeff Bucks'),
  ('brand_tagline','CLASSROOM MARKET'),
  ('brand_mark','JB'),
  ('currency_name','Jeff Bucks'),
  ('currency_symbol','JB'),
  ('market_index_name','D.Coin'),
  ('stock_name_singular','Teacher stock'),
  ('stock_name_plural','Teacher stocks'),
  ('role_label_student','Student'),
  ('role_label_teacher','Teacher'),
  ('role_label_admin','Admin'),
  ('role_label_superadmin','Overall admin')
on conflict(setting_key) do nothing;

alter table public.app_settings enable row level security;
drop policy if exists "signed in users read app settings" on public.app_settings;
drop policy if exists "public can read app display settings" on public.app_settings;
create policy "public can read app display settings" on public.app_settings
  for select to anon, authenticated using (true);
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;

create or replace function public.admin_save_app_settings(p_settings jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_key text;
  v_value text;
  v_count integer := 0;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if not public.is_superadmin() then raise exception 'Only overall admins can change app names.'; end if;
  if jsonb_typeof(p_settings) <> 'object' then raise exception 'Settings must be sent as a list of names and values.'; end if;

  for v_key, v_value in select key, value from jsonb_each_text(p_settings) loop
    if v_key not in (
      'brand_name','brand_tagline','brand_mark','currency_name','currency_symbol','market_index_name',
      'stock_name_singular','stock_name_plural',
      'role_label_student','role_label_teacher','role_label_admin','role_label_superadmin'
    ) then raise exception 'That app setting cannot be changed.'; end if;
    if length(trim(coalesce(v_value,''))) < 1 or length(trim(v_value)) > 40 then
      raise exception 'Each name must contain 1 to 40 characters.';
    end if;
    if v_key = 'brand_mark' and length(trim(v_value)) > 4 then
      raise exception 'The logo letters can be up to 4 characters.';
    end if;
    if v_key = 'currency_symbol' and length(trim(v_value)) > 8 then
      raise exception 'The currency symbol can be up to 8 characters.';
    end if;
    insert into public.app_settings(setting_key,setting_value,updated_at,updated_by)
      values(v_key,trim(v_value),now(),auth.uid())
    on conflict(setting_key) do update
      set setting_value=excluded.setting_value, updated_at=now(), updated_by=auth.uid();
    v_count := v_count + 1;
  end loop;
  return jsonb_build_object('ok',true,'saved',v_count);
end;
$fn$;
revoke all on function public.admin_save_app_settings(jsonb) from public, anon;
grant execute on function public.admin_save_app_settings(jsonb) to authenticated;

-- Update teacher stock display names and symbols without changing IDs or holdings.
create or replace function public.admin_update_teacher_details(
  p_teacher_id uuid, p_name text, p_symbol text
)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_name text := trim(coalesce(p_name,''));
  v_symbol text := upper(trim(coalesce(p_symbol,'')));
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if length(v_name) < 2 or length(v_name) > 80 then
    raise exception 'The stock name must be between 2 and 80 characters.';
  end if;
  if length(v_symbol) < 1 or length(v_symbol) > 8 then
    raise exception 'The stock symbol must be between 1 and 8 characters.';
  end if;
  if exists(select 1 from public.teachers where lower(symbol)=lower(v_symbol) and id<>p_teacher_id) then
    raise exception 'That stock symbol is already in use.';
  end if;
  update public.teachers set name=v_name,symbol=v_symbol where id=p_teacher_id;
  if not found then raise exception 'That teacher stock could not be found.'; end if;
  return jsonb_build_object('ok',true,'name',v_name,'symbol',v_symbol);
end;
$fn$;
revoke all on function public.admin_update_teacher_details(uuid,text,text) from public, anon;
grant execute on function public.admin_update_teacher_details(uuid,text,text) to authenticated;

do $body$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='app_settings'
  ) then
    alter publication supabase_realtime add table public.app_settings;
  end if;
end;
$body$;
