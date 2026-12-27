-- Migration 0013: Meeting reflection questions (EN/HI/MR), question snapshot,
-- 30-minute attendance timing rule (IST), and combined admin reflections RPC.

-- 1. Optional reflection question fields on monthly_meetings
alter table public.monthly_meetings
  add column if not exists reflection_question_en text,
  add column if not exists reflection_question_hi text,
  add column if not exists reflection_question_mr text;

-- 2. Enforce attendance timing in DB:
--    A meeting without a time cannot be marked attended.
--    Marking attended is allowed only from 30 minutes after start (IST).
drop policy if exists "Youths mark own meeting attendance from meeting date" on public.meeting_attendance;
create policy "Youths mark own meeting attendance from meeting date"
  on public.meeting_attendance
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.monthly_meetings m
      join public.profiles p on p.id = auth.uid()
      where m.id = meeting_attendance.meeting_id
        and p.batch_id = m.batch_id
        and m.meeting_date is not null
        and m.meeting_time is not null
        and now() >= (((m.meeting_date + m.meeting_time) at time zone 'Asia/Kolkata') + interval '30 minutes')
    )
  );

-- 3. Meeting reflections table (one editable answer per youth per meeting)
create table if not exists public.meeting_reflections (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.monthly_meetings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_snapshot text not null,
  content text not null check (char_length(trim(content)) >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meeting_id, user_id)
);

create index if not exists idx_meeting_reflections_user
  on public.meeting_reflections(user_id);

create index if not exists idx_meeting_reflections_meeting
  on public.meeting_reflections(meeting_id);

alter table public.meeting_reflections enable row level security;

drop policy if exists "Youths read own meeting reflections" on public.meeting_reflections;
create policy "Youths read own meeting reflections"
  on public.meeting_reflections
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Youths insert own meeting reflection after attending" on public.meeting_reflections;
create policy "Youths insert own meeting reflection after attending"
  on public.meeting_reflections
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meeting_attendance a
      join public.monthly_meetings m on m.id = a.meeting_id
      where a.meeting_id = meeting_reflections.meeting_id
        and a.user_id = auth.uid()
        and (
          nullif(trim(coalesce(m.reflection_question_en, '')), '') is not null
          or nullif(trim(coalesce(m.reflection_question_hi, '')), '') is not null
          or nullif(trim(coalesce(m.reflection_question_mr, '')), '') is not null
        )
    )
  );

drop policy if exists "Youths update own meeting reflection" on public.meeting_reflections;
create policy "Youths update own meeting reflection"
  on public.meeting_reflections
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.meeting_attendance a
      where a.meeting_id = meeting_reflections.meeting_id
        and a.user_id = auth.uid()
    )
  );

-- Keep the original question snapshot locked when a youth edits their answer
create or replace function public.keep_meeting_reflection_question()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.question_snapshot := old.question_snapshot;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_keep_meeting_reflection_question on public.meeting_reflections;
create trigger trg_keep_meeting_reflection_question
  before update on public.meeting_reflections
  for each row execute function public.keep_meeting_reflection_question();

-- 4. Update admin_get_batch_meeting_attendance to also return reflection questions
drop function if exists public.admin_get_batch_meeting_attendance(uuid);
create or replace function public.admin_get_batch_meeting_attendance(p_batch_id uuid)
returns table (
  meeting_id uuid,
  month_number int,
  meeting_date date,
  meeting_time time,
  meeting_link text,
  reflection_question_en text,
  reflection_question_hi text,
  reflection_question_mr text,
  attendee_count bigint,
  attendees jsonb
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    m.id as meeting_id,
    m.month_number,
    m.meeting_date,
    m.meeting_time,
    m.meeting_link,
    m.reflection_question_en,
    m.reflection_question_hi,
    m.reflection_question_mr,
    count(a.id) filter (where p.role = 'youth') as attendee_count,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'user_id', p.id,
          'full_name', coalesce(nullif(trim(p.full_name), ''), p.email, 'Nirman Youth'),
          'attended_at', a.attended_at
        )
        order by a.attended_at desc
      ) filter (where a.id is not null and p.role = 'youth'),
      '[]'::jsonb
    ) as attendees
  from public.monthly_meetings m
  left join public.meeting_attendance a on a.meeting_id = m.id
  left join public.profiles p on p.id = a.user_id
  where m.batch_id = p_batch_id
  group by
    m.id,
    m.month_number,
    m.meeting_date,
    m.meeting_time,
    m.meeting_link,
    m.reflection_question_en,
    m.reflection_question_hi,
    m.reflection_question_mr
  order by m.month_number asc;
end;
$$;

revoke all on function public.admin_get_batch_meeting_attendance(uuid) from public;
grant execute on function public.admin_get_batch_meeting_attendance(uuid) to authenticated;

-- 5. Update admin_get_youth_reflections to include meeting reflections with question_snapshot
drop function if exists public.admin_get_youth_reflections(uuid);
create or replace function public.admin_get_youth_reflections(p_user_id uuid)
returns table (
  reflection_id uuid,
  kind text,
  resource_title text,
  resource_type text,
  question text,
  content text,
  completed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required.';
  end if;

  return query
  select
    r.id as reflection_id,
    'activity'::text as kind,
    res.title as resource_title,
    res.type as resource_type,
    null::text as question,
    r.content,
    r.completed_at
  from public.reflections r
  join public.resources res on res.id = r.resource_id
  join public.profiles p on p.id = r.user_id
  where r.user_id = p_user_id
    and p.role = 'youth'
    and r.admin_visible = true

  union all

  select
    mr.id as reflection_id,
    'meeting'::text as kind,
    ('Month ' || m.month_number || ' Meeting')::text as resource_title,
    'meeting'::text as resource_type,
    mr.question_snapshot as question,
    mr.content,
    mr.updated_at as completed_at
  from public.meeting_reflections mr
  join public.monthly_meetings m on m.id = mr.meeting_id
  join public.profiles p on p.id = mr.user_id
  where mr.user_id = p_user_id
    and p.role = 'youth'

  order by completed_at desc;
end;
$$;

revoke all on function public.admin_get_youth_reflections(uuid) from public;
grant execute on function public.admin_get_youth_reflections(uuid) to authenticated;
