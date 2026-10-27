-- Run after schema.sql and the existing market/admin SQL files.
-- Makes stock trades execute at the post-trade price so immediate round trips
-- cannot profit from the price movement they themselves caused. Also converts
-- any existing D.Coin holdings to Jeff Bucks and disables D.Coin trading.

create or replace function public.trade_asset(p_asset_code text, p_side text, p_quantity numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_balance numeric(12,2);
  v_price numeric(12,2);
  v_execution_price numeric(12,2);
  v_total numeric(12,2);
  v_new_price numeric(12,2);
  v_position numeric(12,2);
  v_teacher public.teachers%rowtype;
  v_state public.market_state%rowtype;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  if p_side not in ('buy','sell') then raise exception 'Choose buy or sell.'; end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 10000 or p_quantity <> trunc(p_quantity) then
    raise exception 'Enter a whole number of shares between 1 and 10000.';
  end if;
  if upper(trim(coalesce(p_asset_code,''))) = 'DCOIN' then
    raise exception 'D.Coin is the read-only classroom market index and cannot be traded.';
  end if;

  select * into v_state from public.market_state where id = 1 for update;
  if not v_state.trading_open then raise exception 'Trading is paused by the administrator.'; end if;
  select balance into v_balance from public.profiles where user_id = v_user for update;
  if not found then raise exception 'Account profile is not ready. Please refresh.'; end if;
  select * into v_teacher from public.teachers where id::text = p_asset_code and active for update;
  if not found then raise exception 'That teacher stock is unavailable.'; end if;
  v_price := v_teacher.price;
  select quantity into v_position from public.positions
    where user_id = v_user and asset_code = upper(p_asset_code) for update;
  v_position := coalesce(v_position,0);

  if p_side = 'buy' then
    v_new_price := greatest(0.10,round(v_price * power(1.005,p_quantity),2));
    v_execution_price := v_new_price;
    v_total := round(v_execution_price * p_quantity,2);
    if v_balance < v_total then raise exception 'Not enough Jeff Bucks for this purchase at the post-trade price.'; end if;
    update public.profiles set balance = balance - v_total where user_id = v_user;
    insert into public.positions(user_id,asset_code,quantity) values(v_user,upper(p_asset_code),p_quantity)
      on conflict(user_id,asset_code) do update set quantity = public.positions.quantity + excluded.quantity;
  else
    if v_position < p_quantity then raise exception 'You do not own enough to sell that amount.'; end if;
    v_new_price := greatest(0.10,round(v_price * power(1.005,-p_quantity),2));
    v_execution_price := v_new_price;
    v_total := round(v_execution_price * p_quantity,2);
    update public.profiles set balance = balance + v_total where user_id = v_user;
    update public.positions set quantity = quantity - p_quantity
      where user_id = v_user and asset_code = upper(p_asset_code);
  end if;

  update public.teachers set price = v_new_price where id = v_teacher.id;
  insert into public.transactions(user_id,asset_code,side,quantity,unit_price,total)
    values(v_user,upper(p_asset_code),p_side,p_quantity,v_execution_price,v_total);
  return jsonb_build_object('ok',true,'unit_price',v_execution_price,'total',v_total,'new_price',v_new_price);
end;
$$;

revoke execute on function public.trade_asset(text,text,numeric) from public, anon;
grant execute on function public.trade_asset(text,text,numeric) to authenticated;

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
  if v_quantity is null or v_quantity < 0 or v_quantity > 10000 or v_quantity <> trunc(v_quantity) then
    raise exception 'Enter a whole number from 0 to 10,000.';
  end if;
  if length(trim(coalesce(p_note,''))) < 2 then raise exception 'Enter a reason for changing the holding.'; end if;
  if not exists(select 1 from public.profiles where user_id = p_user_id and role <> 'superadmin') then
    raise exception 'That account was not found or is an overall admin.';
  end if;
  if v_code = 'DCOIN' then raise exception 'D.Coin is a read-only index and cannot be held.'; end if;
  select upper(id::text), name, price into v_code,v_name,v_price
    from public.teachers where upper(id::text) = v_code;
  if not found then raise exception 'Choose a valid teacher stock.'; end if;
  select quantity into v_old from public.positions where user_id = p_user_id and asset_code = v_code for update;
  v_old := coalesce(v_old,0); v_delta := v_quantity - v_old;
  insert into public.positions(user_id,asset_code,quantity) values(p_user_id,v_code,v_quantity)
    on conflict(user_id,asset_code) do update set quantity = excluded.quantity;
  if v_delta <> 0 then
    insert into public.transactions(user_id,asset_code,side,quantity,unit_price,total,note)
    values(p_user_id,v_code,'admin_adjustment',abs(v_delta),v_price,round(abs(v_delta)*v_price,2),
      left('Admin holding update (' || case when v_delta > 0 then 'added' else 'removed' end || ' shares): ' || trim(p_note),240));
  end if;
  return jsonb_build_object('ok',true,'quantity',v_quantity);
end;
$$;

revoke execute on function public.admin_set_user_holding(uuid,text,numeric,text) from public, anon;
grant execute on function public.admin_set_user_holding(uuid,text,numeric,text) to authenticated;

do $$
declare
  v_holder record;
  v_price numeric(12,2);
  v_total numeric(12,2);
begin
  v_price := public.current_dcoin_price();
  for v_holder in
    select user_id, quantity from public.positions
    where upper(asset_code) = 'DCOIN' and quantity > 0
    order by user_id for update
  loop
    v_total := round(v_price * v_holder.quantity,2);
    update public.profiles set balance = balance + v_total where user_id = v_holder.user_id;
    update public.positions set quantity = 0 where user_id = v_holder.user_id and upper(asset_code) = 'DCOIN';
    insert into public.transactions(user_id,asset_code,side,quantity,unit_price,total,note)
      values(v_holder.user_id,'DCOIN','sell',v_holder.quantity,v_price,v_total,
        left('D.Coin discontinued; refunded at index value JB ' || v_price,240));
  end loop;
end;
$$;
