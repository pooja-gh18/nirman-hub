-- Migration 0012: Monthly meetings, attendance, and per-youth reminder tracking
-- Admins manage monthly meetings (Months 1-12 per batch).
-- Youths view only their batch's meetings and manage only their own attendance
-- (marking attended is enforced by DB time in IST >= meeting_date).
-- Reminder sends are tracked per (meeting_id, user_id, meeting_date) and written only by the server (service_role).

create table if not exists public.monthly_meetings (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  month_number int not null check (month_number between 1 and 12),
  meeting_date date,
  meeting_time time,
  meeting_link text,
  updated_at timestamptz not null default now(),
  unique (batch_id, month_number),
  constraint monthly_meetings_link_https_check
    check (meeting_link is null or meeting_link ~ '^https://')
);

create index if not exists idx_monthly_meetings_date
  on public.monthly_meetings(meeting_date)
  where meeting_date is not null;

alter table public.monthly_meetings enable row level security;

drop policy if exists "Admins manage monthly meetings" on public.monthly_meetings;
create policy "Admins manage monthly meetings"
  on public.monthly_meetings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Youths read own batch monthly meetings" on public.monthly_meetings;
create policy "Youths read own batch monthly meetings"
  on public.monthly_meetings
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.batch_id = monthly_meetings.batch_id
    )
  );

-- Attendance table (youth marks attended / undoes)
create table if not exists public.meeting_attendance (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.monthly_meetings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  attended_at timestamptz not null default now(),
  unique (meeting_id, user_id)
);

create index if not exists idx_meeting_attendance_meeting
  on public.meeting_attendance(meeting_id);

create index if not exists idx_meeting_attendance_user
  on public.meeting_attendance(user_id);

alter table public.meeting_attendance enable row level security;

drop policy if exists "Youths read own meeting attendance" on public.meeting_attendance;
create policy "Youths read own meeting attendance"
  on public.meeting_attendance
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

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
        and (now() at time zone 'Asia/Kolkata')::date >= m.meeting_date
    )
  );

drop policy if exists "Youths undo own meeting attendance" on public.meeting_attendance;
create policy "Youths undo own meeting attendance"
  on public.meeting_attendance
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Server-only reminder tracking table: one row per successful email sent for (meeting_id, user_id, meeting_date).
-- No client policies are defined, so ONLY service_role (server cron) can read or write it.
create table if not exists public.meeting_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.monthly_meetings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  meeting_date date not null,
  sent_at timestamptz not null default now(),
  unique (meeting_id, user_id, meeting_date)
);

alter table public.meeting_reminder_logs enable row level security;

-- Admin-only RPC returning meeting list + attendance counts and attendee names (excluding admins).
create or replace function public.admin_get_batch_meeting_attendance(p_batch_id uuid)
returns table (
  meeting_id uuid,
  month_number int,
  meeting_date date,
  meeting_time time,
  meeting_link text,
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
  group by m.id, m.month_number, m.meeting_date, m.meeting_time, m.meeting_link
  order by m.month_number asc;
end;
$$;

revoke all on function public.admin_get_batch_meeting_attendance(uuid) from public;
grant execute on function public.admin_get_batch_meeting_attendance(uuid) to authenticated;
