-- Run in Supabase SQL Editor to enable teacher/admin graded writing activities.
-- Students may submit up to five responses per day. Each graded score adjusts JB.

-- Clean up server-only AI grading functions/tables from the earlier draft.
drop function if exists public.begin_critical_thinking_attempt(uuid);
drop function if exists public.award_critical_thinking_completion(uuid, integer);
drop table if exists public.critical_thinking_attempts;

-- Exact grade penalties/rewards can make a wallet negative.
alter table public.profiles drop constraint if exists profiles_balance_check;

create table if not exists public.critical_thinking_prompts (
  id text primary key,
  title text not null,
  passage text not null,
  question text not null,
  active boolean not null default true
);
alter table public.critical_thinking_prompts enable row level security;
drop policy if exists "signed in users read active writing prompts" on public.critical_thinking_prompts;
create policy "signed in users read active writing prompts" on public.critical_thinking_prompts
  for select to authenticated using (active);
revoke insert, update, delete on public.critical_thinking_prompts from anon, authenticated;
grant select on public.critical_thinking_prompts to authenticated;

insert into public.critical_thinking_prompts(id,title,passage,question,active) values
('choice-time','The Last Ten Minutes',
 'At Cedar Grove School, students had ten minutes of free choice at the end of Friday. Some chose to read, some drew, and others helped tidy the classroom. When the school added a new reading corner, the principal suggested taking five minutes from free choice so every class could visit it. Maya liked the reading corner, but she also remembered that drawing time helped her calm down after a busy week. Her classmate Leo said students could take turns visiting the corner, so nobody would lose all their choice time. The principal asked the class to recommend a plan and explain who might benefit or be left out.',
 'What plan should the principal choose? Use a detail from the passage, explain how your plan affects different students, and connect it to a choice you have faced. Do not include names or private details.',true),
('school-garden','The Garden Bed',
 'A class had one raised garden bed and enough supplies for either vegetables or native flowers. Vegetables could be used in a class cooking project, but they would need watering during school breaks. Native flowers would need less care and could attract butterflies, though students would not harvest food. Some students suggested splitting the bed, while others worried that both sections would be too small. The class was asked to recommend how to use the space and explain the tradeoffs.',
 'How should the class use the garden bed? Use a passage detail, consider who benefits or has extra work, and connect your view to a time you had to choose between two good ideas. Do not include names or private details.',true),
('book-cart','The Book Cart',
 'The school library received a small grant for a rolling book cart that would visit classrooms. Students could suggest the first set of books. Some wanted graphic novels because they help reluctant readers get started. Others wanted science and history books because their classroom shelves had few nonfiction choices. The cart could only hold twenty books, and the librarian planned to change them every month. The student council needed to suggest a fair way to choose the first collection.',
 'What should the student council put on the first book cart, and how should it choose? Use a detail from the passage, explain how different readers are included, and connect it to a time you helped make a group choice. Do not include names or private details.',true),
('lunch-waste','The Lunch Tray Trial',
 'A school noticed that many unopened snacks were thrown away after lunch. The cafeteria team proposed a sharing table for sealed food, but some students worried that people might feel embarrassed to use it. Another idea was to let students choose smaller portions first and ask for more if they were still hungry. The cafeteria had room to test only one idea for a month. The principal asked students to recommend a plan and explain how the school could tell whether it worked.',
 'Which idea should the school test, or what other plan would you suggest? Use a passage detail, consider different students, and explain one way the school could check whether the plan worked. Do not include names or private details.',true),
('rainy-recess','Rainy-Day Recess',
 'When it rained, students stayed inside for recess. One teacher offered a quiet reading space, while another opened a room for board games and building toys. The game room became crowded, and the reading space was sometimes nearly empty. Some students liked having a calm place; others needed to move after sitting through lessons. Staff could supervise two rooms, but each room needed clear rules and a way for students to take turns.',
 'How should the school organize rainy-day recess? Use a detail from the passage, consider students who want different activities, and connect it to a time you helped make an activity fair. Do not include names or private details.',true)
on conflict (id) do update set title=excluded.title, passage=excluded.passage, question=excluded.question, active=true;

create table if not exists public.critical_thinking_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  student_name text not null,
  prompt_id text not null references public.critical_thinking_prompts(id),
  prompt_title text not null,
  passage text not null,
  question text not null,
  answer text not null check (length(trim(answer)) between 100 and 3000),
  status text not null default 'pending',
  score integer,
  feedback text,
  reward_amount numeric(12,2) not null default 0,
  submitted_at timestamptz not null default now(),
  graded_at timestamptz,
  student_read_at timestamptz,
  graded_by uuid references public.profiles(user_id) on delete set null
);

-- Upgrade safely if the first manual-grading version was already installed.
alter table public.critical_thinking_submissions
  add column if not exists prompt_id text,
  add column if not exists prompt_title text,
  add column if not exists passage text,
  add column if not exists question text,
  add column if not exists reward_amount numeric(12,2) not null default 0,
  add column if not exists student_read_at timestamptz;
update public.critical_thinking_submissions set
  prompt_id=coalesce(prompt_id,'choice-time'),
  prompt_title=coalesce(prompt_title,'The Last Ten Minutes'),
  passage=coalesce(passage,''), question=coalesce(question,'Earlier activity prompt')
where prompt_id is null or prompt_title is null or passage is null or question is null;
alter table public.critical_thinking_submissions
  alter column prompt_id set not null,
  alter column prompt_title set not null,
  alter column passage set not null,
  alter column question set not null;
alter table public.critical_thinking_submissions drop constraint if exists critical_thinking_submissions_status_check;
update public.critical_thinking_submissions set reward_amount=5 where status='passed' and reward_amount=0;
update public.critical_thinking_submissions set status='graded' where status in ('revise','passed');
alter table public.critical_thinking_submissions add constraint critical_thinking_submissions_status_check
  check (status in ('pending','graded'));
drop index if exists public.critical_thinking_one_pending_per_student;
create index if not exists critical_thinking_submissions_queue_idx
  on public.critical_thinking_submissions(status, submitted_at desc);
create index if not exists critical_thinking_submissions_user_idx
  on public.critical_thinking_submissions(user_id, submitted_at desc);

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

create or replace function public.submit_critical_thinking(p_prompt_id text, p_answer text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_name text;
  v_prompt public.critical_thinking_prompts%rowtype;
  v_today_count integer;
  v_submission uuid;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  select role, display_name into v_role, v_name
    from public.profiles where user_id = v_user for update;
  if v_role is null or v_role not in ('student','admin','superadmin') then
    raise exception 'This account cannot submit the student activity.';
  end if;
  if length(trim(coalesce(p_answer,''))) < 100 or length(trim(p_answer)) > 3000 then
    raise exception 'Write between 100 and 3,000 characters before submitting.';
  end if;
  select * into v_prompt from public.critical_thinking_prompts
    where id = p_prompt_id and active;
  if not found then raise exception 'Choose an available writing prompt.'; end if;
  select count(*)::integer into v_today_count from public.critical_thinking_submissions
    where user_id = v_user and submitted_at >= date_trunc('day', now());
  if v_today_count >= 5 then raise exception 'You have submitted five activities today. Try again tomorrow.'; end if;
  insert into public.critical_thinking_submissions(
    user_id,student_name,prompt_id,prompt_title,passage,question,answer
  ) values (v_user,v_name,v_prompt.id,v_prompt.title,v_prompt.passage,v_prompt.question,trim(p_answer))
    returning id into v_submission;
  return jsonb_build_object('ok',true,'submission_id',v_submission,'submissions_today',v_today_count+1);
end;
$fn$;
revoke all on function public.submit_critical_thinking(text,text) from public, anon;
grant execute on function public.submit_critical_thinking(text,text) to authenticated;

-- Students and administrator accounts can mark their own graded results as read.
-- This also lets admins take the writing activity themselves; teachers remain graders only.
create or replace function public.mark_my_critical_thinking_notifications_read()
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_count integer;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  select role into v_role from public.profiles where user_id = v_user;
  if v_role is null or v_role not in ('student','admin','superadmin') then
    raise exception 'This account cannot read student writing notifications.';
  end if;
  update public.critical_thinking_submissions
    set student_read_at = now()
    where user_id = v_user and status = 'graded' and student_read_at is null;
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok',true,'marked_read',v_count);
end;
$fn$;
revoke all on function public.mark_my_critical_thinking_notifications_read() from public, anon;
grant execute on function public.mark_my_critical_thinking_notifications_read() to authenticated;

create or replace function public.admin_grade_critical_thinking(
  p_submission_id uuid, p_score integer, p_feedback text
)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_grader uuid := auth.uid();
  v_role text;
  v_student uuid;
  v_reward numeric(12,2);
  v_side text;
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
  v_reward := case p_score when 0 then -10 when 1 then -5 when 2 then 0 when 3 then 5 else 10 end;
  v_side := case when v_reward > 0 then 'award' when v_reward < 0 then 'deduction' else 'admin_adjustment' end;

  update public.critical_thinking_submissions
    set score=p_score, feedback=trim(p_feedback), status='graded',
        reward_amount=v_reward, graded_at=now(), graded_by=v_grader
    where id=p_submission_id;
  if v_reward <> 0 then
    update public.profiles set balance=balance+v_reward where user_id=v_student;
    insert into public.transactions(user_id,asset_code,side,quantity,unit_price,total,note)
      values(v_student,'JB',v_side,0,0,abs(v_reward),'English critical-thinking score '||p_score||'/4');
  end if;
  return jsonb_build_object('ok',true,'score',p_score,'reward_amount',v_reward);
end;
$fn$;
revoke all on function public.admin_grade_critical_thinking(uuid,integer,text) from public, anon;
grant execute on function public.admin_grade_critical_thinking(uuid,integer,text) to authenticated;

do $body$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='critical_thinking_submissions'
  ) then
    alter publication supabase_realtime add table public.critical_thinking_submissions;
  end if;
end;
$body$;
