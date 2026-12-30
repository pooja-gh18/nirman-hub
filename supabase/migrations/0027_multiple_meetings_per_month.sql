-- Migration 0027: Multiple meetings per month
-- Preserves all existing meetings, attendance, and reflection answers.
-- Enforces:
--   1. Drop unique(batch_id, month_number) so a batch can have multiple meetings per month.
--   2. Add title, is_cancelled, cancelled_at, created_at (backfill existing titles).
--   3. Lock batch_id, month_number, meeting_date, meeting_time once attendance or answers exist.
--   4. Block deleting any meeting that has attendance or answers (for EVERYONE, via trigger).
--   5. Block new attendance or new/updated reflection answers on cancelled meetings (RLS).
--   6. Update admin_get_batch_meeting_attendance, admin_get_youth_reflections, admin_reply_to_reflection.

-- 1. Drop the single-meeting-per-month unique constraint
alter table public.monthly_meetings
  drop constraint if exists monthly_meetings_batch_id_month_number_key;

-- 2. Add new columns
alter table public.monthly_meetings
  add column if not exists title text,
  add column if not exists is_cancelled boolean not null default false,
  add column if not exists cancelled_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

-- Backfill titles for existing meetings
update public.monthly_meetings
set title = 'Month ' || month_number || ' Meeting'
where title is null or trim(title) = '';

alter table public.monthly_meetings
  alter column title set default '';

create index if not exists idx_monthly_meetings_batch_month_date
  on public.monthly_meetings(batch_id, month_number desc, meeting_date desc, meeting_time desc);

-- 3. Trigger: lock batch_id, month_number, meeting_date, meeting_time once attendance or answers exist
create or replace function public.protect_meeting_schedule()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_has_activity boolean := false;
begin
  select (
    exists (select 1 from public.meeting_attendance a where a.meeting_id = old.id)
    or exists (select 1 from public.meeting_reflections r where r.meeting_id = old.id)
  ) into v_has_activity;

  if v_has_activity then
    if new.batch_id is distinct from old.batch_id
       or new.month_number is distinct from old.month_number
       or new.meeting_date is distinct from old.meeting_date
       or new.meeting_time is distinct from old.meeting_time
    then
      raise exception 'MEETING_SCHEDULE_LOCKED: Cannot change batch, month, date, or time after attendance or reflections have been recorded. Cancel this meeting and create a new one instead.';
    end if;
  end if;

  if new.is_cancelled = true and old.is_cancelled = false then
    new.cancelled_at := coalesce(new.cancelled_at, now());
  elsif new.is_cancelled = false then
    new.cancelled_at := null;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_meeting_schedule on public.monthly_meetings;
create trigger trg_protect_meeting_schedule
  before update on public.monthly_meetings
  for each row execute function public.protect_meeting_schedule();

-- 4. Trigger: nobody can delete a meeting with attendance or answers
create or replace function public.prevent_delete_used_meeting()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.meeting_attendance a where a.meeting_id = old.id)
     or exists (select 1 from public.meeting_reflections r where r.meeting_id = old.id)
  then
    raise exception 'MEETING_HAS_RECORDS: Cannot delete a meeting that has attendance or reflection answers. Cancel it instead.';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_prevent_delete_used_meeting on public.monthly_meetings;
create trigger trg_prevent_delete_used_meeting
  before delete on public.monthly_meetings
  for each row execute function public.prevent_delete_used_meeting();

-- 5. RLS: block attendance and new/updated reflection answers on cancelled meetings
drop policy if exists "Youths mark own meeting attendance from meeting date" on public.meeting_attendance;
create policy "Youths mark own meeting attendance from meeting date"
  on public.meeting_attendance
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_approved()
    and exists (
      select 1
      from public.monthly_meetings m
      join public.profiles p on p.id = auth.uid()
      where m.id = meeting_attendance.meeting_id
        and p.batch_id = m.batch_id
        and m.is_cancelled = false
        and m.meeting_date is not null
        and m.meeting_time is not null
        and now() >= (
          ((m.meeting_date::text || ' ' || m.meeting_time::text)::timestamp at time zone 'Asia/Kolkata')
          + interval '30 minutes'
        )
    )
  );

drop policy if exists "Youths insert own meeting reflection after attending" on public.meeting_reflections;
create policy "Youths insert own meeting reflection after attending"
  on public.meeting_reflections
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_approved()
    and exists (
      select 1
      from public.monthly_meetings m
      join public.meeting_attendance a on a.meeting_id = m.id and a.user_id = auth.uid()
      where m.id = meeting_reflections.meeting_id
        and m.is_cancelled = false
    )
  );

drop policy if exists "Youths update own meeting reflection" on public.meeting_reflections;
create policy "Youths update own meeting reflection"
  on public.meeting_reflections
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_approved()
    and exists (
      select 1
      from public.monthly_meetings m
      where m.id = meeting_reflections.meeting_id
        and m.is_cancelled = false
    )
  )
  with check (
    auth.uid() = user_id
    and public.is_approved()
    and exists (
      select 1
      from public.monthly_meetings m
      where m.id = meeting_reflections.meeting_id
        and m.is_cancelled = false
    )
  );

-- 6. Recreate admin_get_batch_meeting_attendance(uuid) to return ALL meetings (including cancelled)
drop function if exists public.admin_get_batch_meeting_attendance(uuid);
create or replace function public.admin_get_batch_meeting_attendance(p_batch_id uuid)
returns table (
  meeting_id uuid,
  month_number int,
  title text,
  meeting_date date,
  meeting_time time,
  meeting_link text,
  reflection_question_en text,
  reflection_question_hi text,
  reflection_question_mr text,
  is_cancelled boolean,
  cancelled_at timestamptz,
  attendee_count bigint,
  reflection_count bigint,
  attendees jsonb,
  created_at timestamptz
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
    coalesce(nullif(trim(m.title), ''), 'Month ' || m.month_number || ' Meeting') as title,
    m.meeting_date,
    m.meeting_time,
    m.meeting_link,
    m.reflection_question_en,
    m.reflection_question_hi,
    m.reflection_question_mr,
    m.is_cancelled,
    m.cancelled_at,
    (
      select count(*)
      from public.meeting_attendance a
      join public.profiles p on p.id = a.user_id
      where a.meeting_id = m.id
        and p.role = 'youth'
        and p.approval_status = 'approved'
    )::bigint as attendee_count,
    (
      select count(*)
      from public.meeting_reflections r
      where r.meeting_id = m.id
    )::bigint as reflection_count,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', p.id,
          'full_name', coalesce(nullif(trim(p.full_name), ''), p.email, 'Nirman Youth'),
          'attended_at', a.attended_at
        )
        order by a.attended_at desc
      )
      from public.meeting_attendance a
      join public.profiles p on p.id = a.user_id
      where a.meeting_id = m.id
        and p.role = 'youth'
        and p.approval_status = 'approved'
    ), '[]'::jsonb) as attendees,
    m.created_at
  from public.monthly_meetings m
  where m.batch_id = p_batch_id
  order by m.month_number desc, m.meeting_date desc nulls last, m.meeting_time desc nulls last, m.created_at desc;
end;
$$;

revoke all on function public.admin_get_batch_meeting_attendance(uuid) from public;
grant execute on function public.admin_get_batch_meeting_attendance(uuid) to authenticated;

-- 7. Update admin_get_youth_reflections(uuid) and admin_reply_to_reflection to use meeting title
drop function if exists public.admin_get_youth_reflections(uuid);
create or replace function public.admin_get_youth_reflections(p_user_id uuid)
returns table (
  reflection_id uuid,
  kind text,
  resource_title text,
  section_name text,
  content_type text,
  question text,
  content text,
  completed_at timestamptz,
  replies jsonb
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
    s.name_en as section_name,
    res.content_type as content_type,
    r.question_snapshot as question,
    r.content,
    r.completed_at,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', rr.id,
          'replyText', rr.reply_text,
          'createdAt', rr.created_at
        ) order by rr.created_at asc
      )
      from public.reflection_replies rr
      where rr.reflection_kind = 'activity'
        and rr.reflection_id = r.id
    ), '[]'::jsonb) as replies
  from public.reflections r
  join public.resources res on res.id = r.resource_id
  join public.resource_sections s on s.id = res.section_id
  join public.profiles p on p.id = r.user_id
  where r.user_id = p_user_id
    and p.role = 'youth'
    and p.approval_status = 'approved'
    and r.admin_visible = true

  union all

  select
    mr.id as reflection_id,
    'meeting'::text as kind,
    coalesce(nullif(trim(m.title), ''), 'Month ' || m.month_number || ' Meeting')::text as resource_title,
    'Monthly Meeting'::text as section_name,
    'question'::text as content_type,
    mr.question_snapshot as question,
    mr.content,
    mr.updated_at as completed_at,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', rr.id,
          'replyText', rr.reply_text,
          'createdAt', rr.created_at
        ) order by rr.created_at asc
      )
      from public.reflection_replies rr
      where rr.reflection_kind = 'meeting'
        and rr.reflection_id = mr.id
    ), '[]'::jsonb) as replies
  from public.meeting_reflections mr
  join public.monthly_meetings m on m.id = mr.meeting_id
  join public.profiles p on p.id = mr.user_id
  where mr.user_id = p_user_id
    and p.role = 'youth'
    and p.approval_status = 'approved'

  union all

  select
    c.id as reflection_id,
    'custom'::text as kind,
    c.title as resource_title,
    'My activity'::text as section_name,
    'action'::text as content_type,
    c.details as question,
    c.reflection_content as content,
    c.completed_at,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', rr.id,
          'replyText', rr.reply_text,
          'createdAt', rr.created_at
        ) order by rr.created_at asc
      )
      from public.reflection_replies rr
      where rr.reflection_kind = 'custom'
        and rr.reflection_id = c.id
    ), '[]'::jsonb) as replies
  from public.custom_plan_activities c
  join public.profiles p on p.id = c.user_id
  where c.user_id = p_user_id
    and p.role = 'youth'
    and p.approval_status = 'approved'
    and c.completed_at is not null

  order by completed_at desc;
end;
$$;

revoke all on function public.admin_get_youth_reflections(uuid) from public;
grant execute on function public.admin_get_youth_reflections(uuid) to authenticated;

create or replace function public.admin_reply_to_reflection(
  p_reflection_kind text,
  p_reflection_id uuid,
  p_reply_text text
)
returns table (
  reply_id uuid,
  reply_text text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reply text := trim(coalesce(p_reply_text, ''));
  v_youth_id uuid;
  v_title text;
  v_reply_id uuid;
  v_created_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required.';
  end if;

  if p_reflection_kind not in ('activity', 'meeting', 'custom') then
    raise exception 'Invalid reflection kind.';
  end if;

  if char_length(v_reply) < 1 or char_length(v_reply) > 2000 then
    raise exception 'Reply must be between 1 and 2000 characters.';
  end if;

  if p_reflection_kind = 'activity' then
    select r.user_id, res.title
      into v_youth_id, v_title
    from public.reflections r
    join public.resources res on res.id = r.resource_id
    join public.profiles p on p.id = r.user_id
    where r.id = p_reflection_id
      and p.role = 'youth'
      and p.approval_status = 'approved'
      and r.admin_visible = true;
  elsif p_reflection_kind = 'meeting' then
    select mr.user_id, coalesce(nullif(trim(m.title), ''), 'Month ' || m.month_number || ' Meeting')
      into v_youth_id, v_title
    from public.meeting_reflections mr
    join public.monthly_meetings m on m.id = mr.meeting_id
    join public.profiles p on p.id = mr.user_id
    where mr.id = p_reflection_id
      and p.role = 'youth'
      and p.approval_status = 'approved';
  elsif p_reflection_kind = 'custom' then
    select c.user_id, c.title
      into v_youth_id, v_title
    from public.custom_plan_activities c
    join public.profiles p on p.id = c.user_id
    where c.id = p_reflection_id
      and p.role = 'youth'
      and p.approval_status = 'approved'
      and c.completed_at is not null;
  end if;

  if v_youth_id is null then
    raise exception 'Reflection not found or not visible to admin.';
  end if;

  insert into public.reflection_replies (
    reflection_kind, reflection_id, youth_id, admin_id, reply_text
  )
  values (
    p_reflection_kind, p_reflection_id, v_youth_id, auth.uid(), v_reply
  )
  returning id, public.reflection_replies.created_at
    into v_reply_id, v_created_at;

  insert into public.notifications (
    user_id, type, title, body, reflection_kind, reflection_id, reply_id, created_by
  )
  values (
    v_youth_id, 'reflection_reply', coalesce(v_title, 'Reflection'),
    v_reply, p_reflection_kind, p_reflection_id, v_reply_id, auth.uid()
  );

  return query select v_reply_id, v_reply, v_created_at;
end;
$$;

revoke all on function public.admin_reply_to_reflection(text, uuid, text) from public;
grant execute on function public.admin_reply_to_reflection(text, uuid, text) to authenticated;
