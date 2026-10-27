-- Admin-only deduction of classroom Jeff Bucks.
-- Run once in Supabase SQL Editor after schema.sql.

alter table public.transactions
  drop constraint if exists transactions_side_check;

alter table public.transactions
  add constraint transactions_side_check
  check (side in ('buy', 'sell', 'award', 'deduction'));

create or replace function public.admin_remove_bucks(
  p_email text,
  p_amount numeric,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_amount numeric(12,2);
  v_balance numeric(12,2);
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;

  v_amount := round(p_amount, 2);
  if p_email is null or v_amount is null or v_amount <= 0 or v_amount > 100000 then
    raise exception 'Enter a student email and an amount above zero.';
  end if;
  if length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'Enter a reason for removing Jeff Bucks.';
  end if;

  select user_id into v_target
  from public.profiles
  where lower(email) = lower(trim(p_email));

  if v_target is null then
    raise exception 'No account found with that email.';
  end if;

  select balance into v_balance
  from public.profiles
  where user_id = v_target
  for update;

  if v_balance < v_amount then
    raise exception 'The student does not have enough Jeff Bucks for this deduction.';
  end if;

  update public.profiles
  set balance = balance - v_amount
  where user_id = v_target;

  insert into public.transactions(user_id, asset_code, side, quantity, unit_price, total, note)
  values (v_target, 'JB', 'deduction', 0, 0, v_amount, left(trim(p_note), 240));

  return jsonb_build_object('ok', true, 'amount', v_amount);
end;
$$;

revoke execute on function public.admin_remove_bucks(text, numeric, text)
from public, anon;

grant execute on function public.admin_remove_bucks(text, numeric, text)
to authenticated;