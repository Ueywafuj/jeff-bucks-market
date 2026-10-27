-- Refund current holders when a teacher stock is removed or permanently deleted.
-- Run once in Supabase SQL Editor after admin_controls.sql and delete_teacher.sql.

create or replace function public.admin_set_teacher_active(p_teacher_id uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teacher public.teachers%rowtype;
  v_state public.market_state%rowtype;
  v_holding record;
  v_total numeric(12,2);
  v_refunded numeric(12,2) := 0;
  v_students integer := 0;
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

  if not p_active then
    for v_holding in
      select user_id, quantity
      from public.positions
      where lower(asset_code) = lower(p_teacher_id::text) and quantity > 0
      order by user_id
      for update
    loop
      v_total := round(v_teacher.price * v_holding.quantity, 2);
      update public.profiles set balance = balance + v_total where user_id = v_holding.user_id;
      update public.positions set quantity = 0 where user_id = v_holding.user_id and lower(asset_code) = lower(p_teacher_id::text);
      insert into public.transactions(user_id, asset_code, side, quantity, unit_price, total, note)
      values (v_holding.user_id, upper(p_teacher_id::text), 'sell', v_holding.quantity, v_teacher.price, v_total,
        left('Stock removal refund: ' || v_teacher.name || ' at JB ' || v_teacher.price || ' per share', 240));
      v_refunded := v_refunded + v_total;
      v_students := v_students + 1;
    end loop;
  end if;

  update public.teachers set active = p_active where id = p_teacher_id;
  return jsonb_build_object('ok', true, 'active', p_active, 'refunded_total', round(v_refunded,2), 'refunded_students', v_students);
end;
$$;

create or replace function public.admin_delete_teacher(p_teacher_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teacher public.teachers%rowtype;
  v_state public.market_state%rowtype;
  v_holding record;
  v_total numeric(12,2);
  v_refunded numeric(12,2) := 0;
  v_students integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;

  select * into v_state from public.market_state where id = 1 for update;
  select * into v_teacher from public.teachers where id = p_teacher_id for update;
  if not found then
    raise exception 'Teacher stock not found.';
  end if;
  if v_teacher.active then
    raise exception 'Remove this stock from trading before permanently deleting it.';
  end if;

  for v_holding in
    select user_id, quantity
    from public.positions
    where lower(asset_code) = lower(p_teacher_id::text) and quantity > 0
    order by user_id
    for update
  loop
    v_total := round(v_teacher.price * v_holding.quantity, 2);
    update public.profiles set balance = balance + v_total where user_id = v_holding.user_id;
    insert into public.transactions(user_id, asset_code, side, quantity, unit_price, total, note)
    values (v_holding.user_id, upper(p_teacher_id::text), 'sell', v_holding.quantity, v_teacher.price, v_total,
      left('Stock deletion refund: ' || v_teacher.name || ' at JB ' || v_teacher.price || ' per share', 240));
    v_refunded := v_refunded + v_total;
    v_students := v_students + 1;
  end loop;

  delete from public.transactions where lower(asset_code) = lower(p_teacher_id::text);
  delete from public.positions where lower(asset_code) = lower(p_teacher_id::text);
  delete from public.teachers where id = p_teacher_id;

  return jsonb_build_object('ok', true, 'refunded_total', round(v_refunded,2), 'refunded_students', v_students);
end;
$$;

revoke execute on function public.admin_set_teacher_active(uuid, boolean) from public, anon;
grant execute on function public.admin_set_teacher_active(uuid, boolean) to authenticated;
revoke execute on function public.admin_delete_teacher(uuid) from public, anon;
grant execute on function public.admin_delete_teacher(uuid) to authenticated;