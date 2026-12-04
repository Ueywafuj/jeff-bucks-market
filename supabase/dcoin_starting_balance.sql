-- Give each new account an opening balance equal to the D.Coin index value
-- at account creation. Existing account balances are not changed.
-- Run after schema.sql, since current_dcoin_price() is created there.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  insert into public.profiles(user_id, display_name, email, balance)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1)),
    new.email,
    round(public.current_dcoin_price(), 2)
  )
  on conflict (user_id) do nothing;
  return new;
end;
$fn$;
