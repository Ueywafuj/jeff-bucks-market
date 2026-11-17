-- Run once in Supabase SQL Editor to enable the English writing activity.
-- Students submit answers; teachers and admins grade them in the app.

-- Remove server-only AI grading functions from the earlier draft, if installed.
drop function if exists public.begin_critical_thinking_attempt(uuid);
drop function if exists public.award_critical_thinking_completion(uuid, integer);
drop table if exists public.critical_thinking_attempts;

create table if not exists public.activity_completions (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  activity_code text not null,
  score integer not null check (score between 3 and 4),
  completed_at timestamptz not null default now(),
  primary key (user_id, activity_code)
);
alter table public.activity_completions enable row level security;
drop policy if exists "users read own activity completions" on public.activity_completions;
create policy "users read own activity completions" on public.activity_completions
  for select to authenticated using (
    user_id = (select auth.uid()) or exists (
      select 1 from public.profiles p where p.user_id = (select auth.uid())
        and p.role in ('teacher','admin','superadmin')
    )
  );
revoke insert, update, delete on public.activity_completions from anon, authenticated;
grant select on public.activity_completions to authenticated;

create table if not exists public.critical_thinking_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  student_name text not null,
  answer text not null check (length(trim(answer)) between 100 and 3000),
  status text not null default 'pending' check (status in ('pending','revise','passed')),
  score integer check (score between 0 and 4),
  feedback text,
  submitted_at timestamptz not null default now(),
  graded_at timestamptz,
  graded_by uuid references public.profiles(user_id) on delete set null
);
create index if not exists critical_thinking_submissions_queue_idx
  on public.critical_thinking_submissions(status, submitted_at);
create index if not exists critical_thinking_submissions_user_idx
  on public.critical_thinking_submissions(user_id, submitted_at desc);
create unique index if not exists critical_thinking_one_pending_per_student
  on public.critical_thinking_submissions(user_id) where status = 'pending';
alter table public.critical_thinking_submissions enable row level security;
drop policy if exists "students read own writing submissions" on public.critical_thinking_submissions;
create policy "students read own writing submissions" on public.critical_thinking_submissions
  for select to authenticated using (
    user_id = (select auth.uid()) or exists (
      select 1 from public.profiles p where p.user_id = (select auth.uid())
        and p.role in ('teacher','admin','superadmin')
    )
  );
revoke all on public.critical_thinking_submissions from anon, authenticated;
grant select on public.critical_thinking_submissions to authenticated;

create or replace function public.submit_critical_thinking(p_answer text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_name text;
  v_submission uuid;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  select role, display_name into v_role, v_name
    from public.profiles where user_id = v_user;
  if v_role is null or v_role not in ('student','admin','superadmin') then
    raise exception 'This account cannot submit the student activity.';
  end if;
  if length(trim(coalesce(p_answer,''))) < 100 or length(trim(p_answer)) > 3000 then
    raise exception 'Write between 100 and 3,000 characters before submitting.';
  end if;
  if exists (select 1 from public.activity_completions
    where user_id = v_user and activity_code = 'english-critical-thinking-v1') then
    raise exception 'This account has already completed the activity and received its reward.';
  end if;
  insert into public.critical_thinking_submissions(user_id, student_name, answer)
    values (v_user, v_name, trim(p_answer)) returning id into v_submission;
  return jsonb_build_object('ok', true, 'submission_id', v_submission);
exception when unique_violation then
  raise exception 'You already have an answer waiting for a teacher or admin to grade.';
end;
$fn$;
revoke all on function public.submit_critical_thinking(text) from public, anon;
grant execute on function public.submit_critical_thinking(text) to authenticated;

create or replace function public.admin_grade_critical_thinking(
  p_submission_id uuid, p_score integer, p_feedback text
)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_grader uuid := auth.uid();
  v_role text;
  v_student uuid;
  v_new_completion uuid;
  v_rewarded boolean := false;
begin
  select role into v_role from public.profiles where user_id = v_grader;
  if v_role is null or v_role not in ('teacher','admin','superadmin') then
    raise exception 'Teacher or administrator access required to grade writing.';
  end if;
  if p_score is null or p_score < 0 or p_score > 4 then
    raise exception 'Choose a score from 0 to 4.';
  end if;
  if length(trim(coalesce(p_feedback,''))) < 2 or length(trim(p_feedback)) > 500 then
    raise exception 'Write feedback between 2 and 500 characters.';
  end if;
  select user_id into v_student from public.critical_thinking_submissions
    where id = p_submission_id and status = 'pending' for update;
  if not found then raise exception 'That submission was already graded or is unavailable.'; end if;
  if v_student = v_grader then raise exception 'You cannot grade your own submission.'; end if;

  update public.critical_thinking_submissions
    set score = p_score, feedback = trim(p_feedback),
        status = case when p_score >= 3 then 'passed' else 'revise' end,
        graded_at = now(), graded_by = v_grader
    where id = p_submission_id;

  if p_score >= 3 then
    insert into public.activity_completions(user_id, activity_code, score)
      values (v_student, 'english-critical-thinking-v1', p_score)
      on conflict (user_id, activity_code) do nothing
      returning user_id into v_new_completion;
    if v_new_completion is not null then
      update public.profiles set balance = balance + 5.00 where user_id = v_student;
      insert into public.transactions(user_id, asset_code, side, quantity, unit_price, total, note)
        values (v_student, 'JB', 'award', 0, 0, 5.00, 'English critical-thinking completion reward');
      v_rewarded := true;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'passed', p_score >= 3, 'rewarded', v_rewarded);
end;
$fn$;
revoke all on function public.admin_grade_critical_thinking(uuid, integer, text) from public, anon;
grant execute on function public.admin_grade_critical_thinking(uuid, integer, text) to authenticated;

do $body$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'critical_thinking_submissions'
  ) then
    alter publication supabase_realtime add table public.critical_thinking_submissions;
  end if;
end;
$body$;
