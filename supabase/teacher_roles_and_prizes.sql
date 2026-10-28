-- Run once in the Supabase SQL Editor after user_admin_and_profiles.sql
-- and trade_slippage_remove_dcoin.sql.
-- New signups remain students. Only superadmins can assign roles.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('student','teacher','admin','superadmin'));

-- Teacher accounts can award currency to students but cannot administer
-- balances, trade, buy prizes, or grant roles.
create or replace function public.admin_award_bucks(p_email text, p_amount numeric, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor_role text;
  v_target uuid;
  v_amount numeric(12,2);
begin
  select role into v_actor_role from public.profiles where user_id = auth.uid();
  if v_actor_role is null or v_actor_role not in ('teacher','admin','superadmin') then
    raise exception 'Teacher or administrator access required.';
  end if;
  v_amount := round(p_amount, 2);
  if p_email is null or v_amount is null or v_amount <= 0 or v_amount > 100000 then
    raise exception 'Enter a valid student email and an amount above zero.';
  end if;
  if v_actor_role = 'teacher' then
    select user_id into v_target from public.profiles
      where lower(email) = lower(trim(p_email)) and role = 'student';
  else
    select user_id into v_target from public.profiles
      where lower(email) = lower(trim(p_email)) and role in ('student','admin','superadmin');
  end if;
  if v_target is null then
    raise exception 'No eligible account found with that email. Teachers can only award students.';
  end if;
  update public.profiles set balance = balance + v_amount where user_id = v_target;
  insert into public.transactions(user_id, asset_code, side, quantity, unit_price, total, note)
    values (v_target, 'JB', 'award', 0, 0, v_amount, left(coalesce(p_note,'Classroom award'), 240));
  return jsonb_build_object('ok', true, 'amount', v_amount);
end;
$$;
revoke execute on function public.admin_award_bucks(text,numeric,text) from public, anon;
grant execute on function public.admin_award_bucks(text,numeric,text) to authenticated;

-- Only overall admins can grant any role. Signups still use the table's
-- student default, and no one can promote an account to superadmin here.
create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_superadmin() then
    raise exception 'Only an overall admin can manage account roles.';
  end if;
  if p_role not in ('student','teacher','admin') then
    raise exception 'Choose student, teacher, or admin.';
  end if;
  update public.profiles set role = p_role
    where user_id = p_user_id and role <> 'superadmin';
  if not found then raise exception 'That account was not found or is an overall admin.'; end if;
  return jsonb_build_object('ok',true,'role',p_role);
end;
$$;
revoke execute on function public.admin_set_user_role(uuid,text) from public, anon;
grant execute on function public.admin_set_user_role(uuid,text) to authenticated;

-- Restrict trading RPCs to students even if a teacher manually calls the API.
create or replace function public.trade_asset(p_asset_code text, p_side text, p_quantity numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_role text;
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
  select role into v_role from public.profiles where user_id = v_user;
  if v_role is null or v_role = 'teacher' then
    raise exception 'Teacher accounts cannot trade teacher stocks.';
  end if;
  if p_side not in ('buy','sell') then raise exception 'Choose buy or sell.'; end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 10000 or p_quantity <> trunc(p_quantity) then
    raise exception 'Enter a whole number of shares between 1 and 10000.';
  end if;
  if upper(trim(coalesce(p_asset_code,''))) = 'DCOIN' then
    raise exception 'D.Coin is the read-only classroom index and cannot be traded.';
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

-- Direct admin balance adjustments and share grants also target students only.
create or replace function public.admin_set_user_balance(p_user_id uuid, p_balance numeric, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_old numeric(12,2);
  v_new numeric(12,2);
  v_delta numeric(12,2);
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  v_new := round(p_balance, 2);
  if v_new is null or v_new < 0 or v_new > 1000000 then
    raise exception 'Enter a balance from JB 0 to JB 1,000,000.';
  end if;
  if length(trim(coalesce(p_note,''))) < 2 then raise exception 'Enter a reason for changing the balance.'; end if;
  select balance into v_old from public.profiles
    where user_id = p_user_id and role in ('student','admin') for update;
  if not found then raise exception 'That student or administrator account was not found.'; end if;
  v_delta := v_new - v_old;
  update public.profiles set balance = v_new where user_id = p_user_id;
  if v_delta <> 0 then
    insert into public.transactions(user_id,asset_code,side,quantity,unit_price,total,note)
      values(p_user_id,'JB',case when v_delta > 0 then 'award' else 'deduction' end,0,0,abs(v_delta),
        left('Admin balance update: ' || trim(p_note),240));
  end if;
  return jsonb_build_object('ok',true,'balance',v_new);
end;
$$;
revoke execute on function public.admin_set_user_balance(uuid,numeric,text) from public, anon;
grant execute on function public.admin_set_user_balance(uuid,numeric,text) to authenticated;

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
    raise exception 'Enter a quantity from 0 to 10,000.';
  end if;
  if length(trim(coalesce(p_note,''))) < 2 then raise exception 'Enter a reason for changing the holding.'; end if;
  if not exists(select 1 from public.profiles where user_id = p_user_id and role in ('student','admin')) then
    raise exception 'That student or administrator account was not found.';
  end if;
  if v_code = 'DCOIN' then raise exception 'D.Coin is a read-only index and cannot be held.'; end if;
  select upper(id::text), name, price into v_code,v_name,v_price
    from public.teachers where upper(id::text) = v_code;
  if not found then raise exception 'Choose a valid teacher stock.'; end if;
  select quantity into v_old from public.positions
    where user_id = p_user_id and asset_code = v_code for update;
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
revoke execute on function public.admin_set_user_holding(uuid,text,numeric,text) from public, anon;
grant execute on function public.admin_set_user_holding(uuid,text,numeric,text) to authenticated;

create table if not exists public.prizes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 80),
  price numeric(12,2) not null check (price > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.prize_holdings (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  prize_id uuid not null references public.prizes(id) on delete restrict,
  quantity integer not null default 0 check (quantity >= 0),
  primary key (user_id, prize_id)
);

create table if not exists public.prize_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  prize_id uuid references public.prizes(id) on delete set null,
  prize_name text not null,
  actor_id uuid references public.profiles(user_id) on delete set null,
  event_type text not null check (event_type in ('purchase','redeemed')),
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now()
);
create index if not exists prize_events_user_created_idx
  on public.prize_events(user_id, created_at desc);

alter table public.prizes enable row level security;
alter table public.prize_holdings enable row level security;
alter table public.prize_events enable row level security;
drop policy if exists "prizes visible to signed in users" on public.prizes;
create policy "prizes visible to signed in users" on public.prizes
  for select to authenticated using (true);
drop policy if exists "prize holdings read self or admin" on public.prize_holdings;
create policy "prize holdings read self or admin" on public.prize_holdings
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "prize events read self or admin" on public.prize_events;
create policy "prize events read self or admin" on public.prize_events
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
revoke insert, update, delete on public.prizes, public.prize_holdings, public.prize_events
  from anon, authenticated;
grant select on public.prizes, public.prize_holdings, public.prize_events to authenticated;
grant usage, select on sequence public.prize_events_id_seq to authenticated;

create or replace function public.admin_add_prize(p_name text, p_price numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prize_id uuid; v_price numeric(12,2);
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  v_price := round(p_price,2);
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(p_name)) > 80
     or v_price is null or v_price <= 0 or v_price > 1000000 then
    raise exception 'Enter a prize name and a price above zero.';
  end if;
  insert into public.prizes(name,price) values(trim(p_name),v_price) returning id into v_prize_id;
  return jsonb_build_object('ok',true,'id',v_prize_id);
end;
$$;

create or replace function public.admin_set_prize_active(p_prize_id uuid, p_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  update public.prizes set active = p_active where id = p_prize_id;
  if not found then raise exception 'That prize was not found.'; end if;
  return jsonb_build_object('ok',true,'active',p_active);
end;
$$;

-- Permanently remove a prize only after all owned copies have been redeemed.
-- Historical prize events keep their name and become detached from the catalog.
create or replace function public.admin_delete_prize(p_prize_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_prize_name text; v_active boolean;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  select name,active into v_prize_name,v_active from public.prizes where id = p_prize_id for update;
  if not found then raise exception 'That prize was not found.'; end if;
  if v_active then raise exception 'Remove the prize from the market before permanently deleting it.'; end if;
  if exists(select 1 from public.prize_holdings where prize_id = p_prize_id and quantity > 0) then
    raise exception 'Redeem all copies currently held by students before permanently deleting this prize.';
  end if;
  delete from public.prize_holdings where prize_id = p_prize_id;
  delete from public.prizes where id = p_prize_id;
  return jsonb_build_object('ok',true,'name',v_prize_name);
end;
$$;

create or replace function public.purchase_prize(p_prize_id uuid, p_quantity integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_balance numeric(12,2);
  v_price numeric(12,2);
  v_name text;
  v_total numeric(12,2);
  v_state public.market_state%rowtype;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  select role into v_role from public.profiles where user_id = v_user;
  if v_role is null or v_role = 'teacher' then
    raise exception 'Teacher accounts cannot buy prizes.';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 1000 then
    raise exception 'Choose a whole number from 1 to 1,000.';
  end if;
  select * into v_state from public.market_state where id = 1 for update;
  if not v_state.trading_open then raise exception 'Purchases are paused by the administrator.'; end if;
  select balance into v_balance from public.profiles where user_id = v_user for update;
  select name,price into v_name,v_price from public.prizes where id = p_prize_id and active for update;
  if not found then raise exception 'That prize is unavailable.'; end if;
  v_total := round(v_price * p_quantity,2);
  if v_balance < v_total then raise exception 'Not enough Jeff Bucks for that many prizes.'; end if;
  update public.profiles set balance = balance - v_total where user_id = v_user;
  insert into public.prize_holdings(user_id,prize_id,quantity) values(v_user,p_prize_id,p_quantity)
    on conflict(user_id,prize_id) do update
      set quantity = public.prize_holdings.quantity + excluded.quantity;
  insert into public.prize_events(user_id,prize_id,prize_name,actor_id,event_type,quantity,unit_price)
    values(v_user,p_prize_id,v_name,v_user,'purchase',p_quantity,v_price);
  return jsonb_build_object('ok',true,'quantity',p_quantity,'total',v_total);
end;
$$;

create or replace function public.admin_redeem_prize(p_user_id uuid, p_prize_id uuid, p_quantity integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_price numeric(12,2);
  v_owned integer;
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 1000 then
    raise exception 'Choose a whole number from 1 to 1,000.';
  end if;
  if not exists(select 1 from public.profiles where user_id = p_user_id and role <> 'teacher') then
    raise exception 'A teacher account cannot hold or redeem prizes.';
  end if;
  select name,price into v_name,v_price from public.prizes where id = p_prize_id;
  if not found then raise exception 'That prize was not found.'; end if;
  select quantity into v_owned from public.prize_holdings
    where user_id = p_user_id and prize_id = p_prize_id for update;
  if v_owned is null or v_owned < p_quantity then raise exception 'That student does not own enough of this prize.'; end if;
  update public.prize_holdings set quantity = quantity - p_quantity
    where user_id = p_user_id and prize_id = p_prize_id;
  insert into public.prize_events(user_id,prize_id,prize_name,actor_id,event_type,quantity,unit_price)
    values(p_user_id,p_prize_id,v_name,auth.uid(),'redeemed',p_quantity,v_price);
  return jsonb_build_object('ok',true,'quantity',p_quantity);
end;
$$;

revoke execute on function public.admin_add_prize(text,numeric) from public, anon;
grant execute on function public.admin_add_prize(text,numeric) to authenticated;
revoke execute on function public.admin_set_prize_active(uuid,boolean) from public, anon;
grant execute on function public.admin_set_prize_active(uuid,boolean) to authenticated;
revoke execute on function public.admin_delete_prize(uuid) from public, anon;
grant execute on function public.admin_delete_prize(uuid) to authenticated;
revoke execute on function public.purchase_prize(uuid,integer) from public, anon;
grant execute on function public.purchase_prize(uuid,integer) to authenticated;
revoke execute on function public.admin_redeem_prize(uuid,uuid,integer) from public, anon;
grant execute on function public.admin_redeem_prize(uuid,uuid,integer) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.prizes;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.prize_holdings;
exception when duplicate_object then null; when undefined_object then null; end $$;
