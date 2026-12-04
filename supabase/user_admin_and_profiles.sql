-- Run once in Supabase SQL Editor after the existing Jeff Bucks SQL files.
-- Existing manually appointed admins become overall admins. Overall admins can
-- appoint regular admins; regular admins can manage the classroom market/users,
-- but cannot grant or remove administrator access.
-- WARNING: this migration promotes every profile currently having role='admin'
-- to 'superadmin'. Do not rerun it after assigning regular admins in the app.

alter table public.profiles add column if not exists avatar_color text not null default '#216a51';
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'superadmin' where role = 'admin';
alter table public.profiles add constraint profiles_role_check check (role in ('student','admin','superadmin'));

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role in ('admin','superadmin')
  )
$$;

create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role = 'superadmin'
  )
$$;

alter table public.transactions drop constraint if exists transactions_side_check;
alter table public.transactions add constraint transactions_side_check
  check (side in ('buy','sell','award','deduction','admin_adjustment'));

create or replace function public.update_my_profile(p_display_name text, p_avatar_color text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if length(trim(coalesce(p_display_name,''))) < 2 or length(trim(p_display_name)) > 40 then
    raise exception 'Name must be between 2 and 40 characters.';
  end if;
  if p_avatar_color not in ('#216a51','#2855a6','#9a4f79','#b66a20','#586275','#8a4e35') then
    raise exception 'Choose one of the available profile colors.';
  end if;
  update public.profiles
    set display_name = trim(p_display_name), avatar_color = p_avatar_color
    where user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_set_user_name(p_user_id uuid, p_display_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if length(trim(coalesce(p_display_name,''))) < 2 or length(trim(p_display_name)) > 40 then
    raise exception 'Name must be between 2 and 40 characters.';
  end if;
  update public.profiles set display_name = trim(p_display_name)
    where user_id = p_user_id and role <> 'superadmin';
  if not found then raise exception 'That account was not found or is an overall admin.'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_set_user_balance(p_user_id uuid, p_balance numeric, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_old numeric(12,2);
  v_new numeric(12,2);
  v_delta numeric(12,2);
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  v_new := round(p_balance, 2);
  if v_new is null or v_new < 0 or v_new > 1000000 then raise exception 'Enter a balance from JB 0 to JB 1,000,000.'; end if;
  if length(trim(coalesce(p_note,''))) < 2 then raise exception 'Enter a reason for changing the balance.'; end if;
  select balance into v_old from public.profiles where user_id = p_user_id and role <> 'superadmin' for update;
  if not found then raise exception 'That account was not found or is an overall admin.'; end if;
  v_delta := v_new - v_old;
  update public.profiles set balance = v_new where user_id = p_user_id;
  if v_delta <> 0 then
    insert into public.transactions(user_id,asset_code,side,quantity,unit_price,total,note)
    values (p_user_id,'JB',case when v_delta > 0 then 'award' else 'deduction' end,0,0,abs(v_delta),
      left('Admin balance update: ' || trim(p_note),240));
  end if;
  return jsonb_build_object('ok',true,'balance',v_new);
end;
$$;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_superadmin() then raise exception 'Only an overall admin can manage admin access.'; end if;
  if p_role not in ('student','admin') then raise exception 'Choose student or admin.'; end if;
  update public.profiles set role = p_role where user_id = p_user_id and role <> 'superadmin';
  if not found then raise exception 'That account was not found or is an overall admin.'; end if;
  return jsonb_build_object('ok',true,'role',p_role);
end;
$$;

create or replace function public.admin_set_user_holding(p_user_id uuid, p_asset_code text, p_quantity numeric, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(coalesce(p_asset_code,'')));
  v_quantity numeric(12,2);
  v_old numeric(12,2);
  v_price numeric(12,2);
  v_name text;
  v_delta numeric(12,2);
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  v_quantity := round(p_quantity,2);
  if v_quantity is null or v_quantity < 0 or v_quantity > 10000 or v_quantity <> trunc(v_quantity) then raise exception 'Enter a quantity from 0 to 10,000.'; end if;
  if length(trim(coalesce(p_note,''))) < 2 then raise exception 'Enter a reason for changing the holding.'; end if;
  if not exists(select 1 from public.profiles where user_id = p_user_id and role <> 'superadmin') then
    raise exception 'That account was not found or is an overall admin.';
  end if;
  if v_code = 'DCOIN' then raise exception 'D.Coin is a read-only index and cannot be held.'; end if;
  select upper(id::text), name, price into v_code,v_name,v_price
    from public.teachers where upper(id::text) = v_code;
  if not found then raise exception 'Choose a valid teacher stock.'; end if;
  select quantity into v_old from public.positions where user_id = p_user_id and asset_code = v_code for update;
  v_old := coalesce(v_old,0);
  v_delta := v_quantity - v_old;
  insert into public.positions(user_id,asset_code,quantity) values (p_user_id,v_code,v_quantity)
    on conflict (user_id,asset_code) do update set quantity = excluded.quantity;
  if v_delta <> 0 then
    insert into public.transactions(user_id,asset_code,side,quantity,unit_price,total,note)
    values (p_user_id,v_code,'admin_adjustment',abs(v_delta),v_price,round(abs(v_delta)*v_price,2),
      left('Admin holding update (' || case when v_delta > 0 then 'added' else 'removed' end || ' shares): ' || trim(p_note),240));
  end if;
  return jsonb_build_object('ok',true,'quantity',v_quantity);
end;
$$;

revoke execute on function public.is_superadmin() from public, anon;
grant execute on function public.is_superadmin() to authenticated;
revoke execute on function public.update_my_profile(text,text) from public, anon;
grant execute on function public.update_my_profile(text,text) to authenticated;
revoke execute on function public.admin_set_user_name(uuid,text) from public, anon;
grant execute on function public.admin_set_user_name(uuid,text) to authenticated;
revoke execute on function public.admin_set_user_balance(uuid,numeric,text) from public, anon;
grant execute on function public.admin_set_user_balance(uuid,numeric,text) to authenticated;
revoke execute on function public.admin_set_user_role(uuid,text) from public, anon;
grant execute on function public.admin_set_user_role(uuid,text) to authenticated;
revoke execute on function public.admin_set_user_holding(uuid,text,numeric,text) from public, anon;
grant execute on function public.admin_set_user_holding(uuid,text,numeric,text) to authenticated;
