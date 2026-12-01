-- Run in Supabase SQL Editor after the existing Jeff Bucks setup scripts.
-- Shared welcome/help text is readable by signed-in users. Only overall admins
-- can change it or read submitted feedback.

create table if not exists public.app_pages (
  page_key text primary key,
  title text not null,
  content text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(user_id) on delete set null
);

insert into public.app_pages(page_key,title,content) values
('welcome','Welcome to Jeff Bucks','Welcome! Use the Market to browse teacher stocks and classroom prizes. Check My portfolio to see what you own, and visit the English challenge to submit writing for feedback.'),
('help_home','Home help','Start here for an overview of the classroom market. Use the menu to open the market, your portfolio, the English challenge, or your profile.'),
('help_market','Market help','Browse available teacher stocks and classroom prizes. Purchases use Jeff Bucks (JB), classroom credits with no real money value.'),
('help_portfolio','My portfolio help','See your teacher stock holdings, prizes, and recent account activity here.'),
('help_profile','Profile help','Update your display name, profile color, and theme. You can also send app feedback to the overall admins.'),
('help_english','English challenge help','Choose a passage, write a response, and submit it for a teacher or admin to grade. You can submit up to five responses per day.'),
('help_notifications','Notifications help','See new writing results and comments. Teachers and admins can open the grading queue for work waiting to be reviewed.'),
('help_grade','Grade writing help','Read pending student responses, choose a score from 0 to 4, and leave a comment before saving the grade.'),
('help_admin','Admin help','Use these controls to manage accounts, Jeff Bucks, teacher stocks, prizes, and classroom roles.'),
('help_add_jb','Teacher help','Enter a student account email, amount, and reason to award classroom Jeff Bucks.')
on conflict(page_key) do nothing;

alter table public.app_pages enable row level security;
drop policy if exists "signed in users read app page text" on public.app_pages;
create policy "signed in users read app page text" on public.app_pages
  for select to authenticated using (true);
revoke all on public.app_pages from anon, authenticated;
grant select on public.app_pages to authenticated;

create table if not exists public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  display_name text not null,
  message text not null check (length(trim(message)) between 3 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists app_feedback_created_idx on public.app_feedback(created_at desc);
alter table public.app_feedback enable row level security;
drop policy if exists "overall admins read app feedback" on public.app_feedback;
create policy "overall admins read app feedback" on public.app_feedback
  for select to authenticated using (public.is_superadmin());
revoke all on public.app_feedback from anon, authenticated;
grant select on public.app_feedback to authenticated;

create or replace function public.submit_app_feedback(p_message text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_user uuid := auth.uid();
  v_name text;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  if length(trim(coalesce(p_message,''))) < 3 or length(trim(p_message)) > 2000 then
    raise exception 'Feedback must be between 3 and 2,000 characters.';
  end if;
  select display_name into v_name from public.profiles where user_id=v_user;
  insert into public.app_feedback(user_id,display_name,message)
    values(v_user,coalesce(v_name,'User'),trim(p_message));
  return jsonb_build_object('ok',true);
end;
$fn$;
revoke all on function public.submit_app_feedback(text) from public, anon;
grant execute on function public.submit_app_feedback(text) to authenticated;

create or replace function public.save_app_page_content(p_page_key text, p_title text, p_content text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if not public.is_superadmin() then raise exception 'Only overall admins can edit app pages.'; end if;
  if p_page_key not in ('welcome','help_home','help_market','help_portfolio','help_profile','help_english','help_notifications','help_grade','help_admin','help_add_jb') then
    raise exception 'That page cannot be edited here.';
  end if;
  if length(trim(coalesce(p_title,''))) < 1 or length(trim(p_title)) > 100 then
    raise exception 'The title must be between 1 and 100 characters.';
  end if;
  if length(coalesce(p_content,'')) > 10000 then raise exception 'Page text must be 10,000 characters or less.'; end if;
  insert into public.app_pages(page_key,title,content,updated_at,updated_by)
    values(p_page_key,trim(p_title),trim(p_content),now(),auth.uid())
  on conflict(page_key) do update set title=excluded.title,content=excluded.content,updated_at=now(),updated_by=auth.uid();
  return jsonb_build_object('ok',true);
end;
$fn$;
revoke all on function public.save_app_page_content(text,text,text) from public, anon;
grant execute on function public.save_app_page_content(text,text,text) to authenticated;

do $body$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='app_pages') then
    alter publication supabase_realtime add table public.app_pages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='app_feedback') then
    alter publication supabase_realtime add table public.app_feedback;
  end if;
end;
$body$;
