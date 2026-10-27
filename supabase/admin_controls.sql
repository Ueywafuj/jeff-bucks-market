-- Admin market controls for teacher stock prices and market listings.
-- Run once in Supabase Dashboard > SQL Editor after schema.sql.

create or replace function public.admin_set_teacher_price(p_teacher_id uuid, p_new_price numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_price numeric(12,2);
  v_teacher public.teachers%rowtype;
  v_state public.market_state%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  v_price := round(p_new_price, 2);
  if v_price is null or v_price < 0.10 or v_price > 1000000 then
    raise exception 'Enter a price from JB 0.10 to JB 1,000,000.';
  end if;
  select * into v_state from public.market_state where id = 1 for update;
  select * into v_teacher from public.teachers where id = p_teacher_id for update;
  if not found then raise exception 'Teacher stock not found.'; end if;
  update public.teachers set price = v_price where id = p_teacher_id;
  return jsonb_build_object('ok', true, 'price', v_price);
end;
$$;

create or replace function public.admin_set_teacher_active(p_teacher_id uuid, p_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_teacher public.teachers%rowtype;
  v_state public.market_state%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_active is null then raise exception 'Choose whether this stock is active.'; end if;
  select * into v_state from public.market_state where id = 1 for update;
  select * into v_teacher from public.teachers where id = p_teacher_id for update;
  if not found then raise exception 'Teacher stock not found.'; end if;
  if not p_active and exists (
    select 1 from public.positions where lower(asset_code) = lower(p_teacher_id::text) and quantity > 0
  ) then
    raise exception 'Students still own shares in this stock. Have them sell their shares before removing it.';
  end if;
  update public.teachers set active = p_active where id = p_teacher_id;
  return jsonb_build_object('ok', true, 'active', p_active);
end;
$$;

revoke execute on function public.admin_set_teacher_price(uuid,numeric) from public, anon;
grant execute on function public.admin_set_teacher_price(uuid,numeric) to authenticated;
revoke execute on function public.admin_set_teacher_active(uuid,boolean) from public, anon;
grant execute on function public.admin_set_teacher_active(uuid,boolean) to authenticated;