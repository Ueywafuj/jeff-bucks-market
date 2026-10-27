-- Jeff Bucks classroom market MVP
-- Run once in Supabase Dashboard > SQL Editor. This uses classroom credits only.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  email text,
  role text not null default 'student' check (role in ('student','admin')),
  balance numeric(12,2) not null default 0 check (balance >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  symbol text not null unique,
  price numeric(12,2) not null check (price > 0),
  base_price numeric(12,2) not null check (base_price > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.market_state (
  id integer primary key check (id = 1),
  trading_open boolean not null default true
);
insert into public.market_state(id) values (1) on conflict (id) do nothing;

create table if not exists public.positions (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  asset_code text not null,
  quantity numeric(12,2) not null default 0 check (quantity >= 0),
  primary key (user_id, asset_code)
);

create table if not exists public.transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(user_id),
  asset_code text not null,
  side text not null check (side in ('buy','sell','award')),
  quantity numeric(12,2) not null default 0,
  unit_price numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists transactions_user_created_idx on public.transactions(user_id, created_at desc);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(user_id, display_name, email)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1)), new.email)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where user_id = (select auth.uid()) and role = 'admin')
$$;

alter table public.profiles enable row level security;
alter table public.teachers enable row level security;
alter table public.market_state enable row level security;
alter table public.positions enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "profiles read self or admin" on public.profiles;
create policy "profiles read self or admin" on public.profiles for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "teachers visible to signed in users" on public.teachers;
create policy "teachers visible to signed in users" on public.teachers for select to authenticated using (true);
drop policy if exists "market state visible to signed in users" on public.market_state;
create policy "market state visible to signed in users" on public.market_state for select to authenticated using (true);
drop policy if exists "positions read self or admin" on public.positions;
create policy "positions read self or admin" on public.positions for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "transactions read self or admin" on public.transactions;
create policy "transactions read self or admin" on public.transactions for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

-- Writes happen only through these server-side database functions.
revoke insert, update, delete on public.profiles, public.teachers, public.market_state, public.positions, public.transactions from anon, authenticated;
grant select on public.profiles, public.teachers, public.market_state, public.positions, public.transactions to authenticated;
grant usage, select on sequence public.transactions_id_seq to authenticated;

create or replace function public.current_dcoin_price()
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(round(avg(price / base_price) * 100, 2), 100)::numeric
  from public.teachers where active
$$;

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

create or replace function public.admin_award_bucks(p_email text, p_amount numeric, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_target uuid; v_amount numeric(12,2);
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  v_amount := round(p_amount, 2);
  if p_email is null or v_amount <= 0 or v_amount > 100000 then raise exception 'Enter a valid student email and an amount above zero.'; end if;
  select user_id into v_target from public.profiles where lower(email) = lower(trim(p_email));
  if v_target is null then raise exception 'No account found with that email.'; end if;
  update public.profiles set balance = balance + v_amount where user_id = v_target;
  insert into public.transactions(user_id, asset_code, side, quantity, unit_price, total, note)
  values (v_target, 'JB', 'award', 0, 0, v_amount, left(coalesce(p_note,'Classroom award'), 240));
  return jsonb_build_object('ok', true, 'amount', v_amount);
end;
$$;

create or replace function public.admin_add_teacher(p_name text, p_symbol text, p_starting_price numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_price numeric(12,2);
begin
  if not public.is_admin() then raise exception 'Administrator access required.'; end if;
  v_price := round(p_starting_price, 2);
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(coalesce(p_symbol,''))) < 2 or v_price <= 0 then raise exception 'Enter a name, symbol, and starting price above zero.'; end if;
  insert into public.teachers(name, symbol, price, base_price) values (trim(p_name), upper(trim(p_symbol)), v_price, v_price);
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke execute on function public.current_dcoin_price() from public, anon;
grant execute on function public.current_dcoin_price() to authenticated;
revoke execute on function public.trade_asset(text,text,numeric) from public, anon;
grant execute on function public.trade_asset(text,text,numeric) to authenticated;
revoke execute on function public.admin_award_bucks(text,numeric,text) from public, anon;
grant execute on function public.admin_award_bucks(text,numeric,text) to authenticated;
revoke execute on function public.admin_add_teacher(text,text,numeric) from public, anon;
grant execute on function public.admin_add_teacher(text,text,numeric) to authenticated;

-- Seed a few placeholders only. An administrator can add the real teacher stocks in the app.
insert into public.teachers(name, symbol, price, base_price) values
  ('Sample Teacher One','TEACH1',10,10), ('Sample Teacher Two','TEACH2',10,10)
on conflict (symbol) do nothing;

-- Live market data: publish only rows safe for signed-in users to see.
do $$ begin
  alter publication supabase_realtime add table public.teachers;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.market_state;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.positions;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.transactions;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- After running user_admin_and_profiles.sql, grant overall admin access in SQL Editor:
-- update public.profiles set role = 'superadmin' where lower(email) = lower('YOUR_EMAIL_HERE');
