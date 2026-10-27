-- Permanently delete a teacher stock only when it has no dependent student records.
-- Run once in Supabase SQL Editor after schema.sql and admin_controls.sql.

create or replace function public.admin_set_teacher_active(p_teacher_id uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teacher public.teachers%rowtype;
  v_state public.market_state%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if p_active is null then
    raise exception 'Choose whether this stock is active.';
  end if;
  select * into v_state from public.market_state where id = 1 for update;
  select * into v_teacher from public.teachers where id = p_teacher_id for update;
  if not found then
    raise exception 'Teacher stock not found.';
  end if;
  if not p_active and exists (
    select 1 from public.positions
    where lower(asset_code) = lower(p_teacher_id::text) and quantity > 0
  ) then
    raise exception 'Students still own shares in this stock. Have them sell their shares before removing it.';
  end if;
  update public.teachers set active = p_active where id = p_teacher_id;
  return jsonb_build_object('ok', true, 'active', p_active);
end;
$$;

revoke execute on function public.admin_set_teacher_active(uuid, boolean) from public, anon;
grant execute on function public.admin_set_teacher_active(uuid, boolean) to authenticated;
create or replace function public.admin_delete_teacher(p_teacher_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teacher public.teachers%rowtype;
  v_state public.market_state%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;

  select * into v_state
  from public.market_state
  where id = 1
  for update;

  select * into v_teacher
  from public.teachers
  where id = p_teacher_id
  for update;

  if not found then
    raise exception 'Teacher stock not found.';
  end if;

  if v_teacher.active then
    raise exception 'Remove this stock from trading before permanently deleting it.';
  end if;

  if exists (
    select 1 from public.positions
    where lower(asset_code) = lower(p_teacher_id::text)
  ) or exists (
    select 1 from public.transactions
    where lower(asset_code) = lower(p_teacher_id::text)
  ) then
    raise exception 'This stock has student holdings or trade history. Keep it removed from trading to preserve those records.';
  end if;

  delete from public.teachers where id = p_teacher_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.admin_delete_teacher(uuid) from public, anon;
grant execute on function public.admin_delete_teacher(uuid) to authenticated;