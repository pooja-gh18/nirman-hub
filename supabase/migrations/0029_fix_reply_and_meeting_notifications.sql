-- Migration 0029:
-- 1. Fix admin_reply_to_reflection bug where SELECT ... INTO overwrote v_reply with NULL
--    when p_client_request_id was not found yet (causing NOT NULL violation on reply_text).
-- 2. Automatic database-side notifications for monthly meetings:
--      - meeting_scheduled (on INSERT, when not cancelled)
--      - meeting_cancelled (when is_cancelled flips false -> true)
--      - meeting_updated   (when meeting_link or meeting_time changes on an active meeting)
--    Targets ONLY approved, completed youths of that batch.
--    Deduplicated per (user_id, event_key) so repeated taps never duplicate notifications.
--    Wrapped in EXCEPTION block so a notification error NEVER blocks saving the meeting.

-- ============================================================
-- 1. Fix admin_reply_to_reflection (keep security checks intact)
-- ============================================================
alter table public.reflection_replies
  add column if not exists client_request_id uuid unique;

drop function if exists public.admin_reply_to_reflection(text, uuid, text);
drop function if exists public.admin_reply_to_reflection(text, uuid, text, uuid);

create or replace function public.admin_reply_to_reflection(
  p_reflection_kind text,
  p_reflection_id uuid,
  p_reply_text text,
  p_client_request_id uuid default null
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
  v_existing_id uuid;
  v_existing_reply text;
  v_existing_created timestamptz;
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

  -- Idempotency check using SEPARATE variables so v_reply is never overwritten to NULL
  if p_client_request_id is not null then
    select rr.id, rr.reply_text, rr.created_at
      into v_existing_id, v_existing_reply, v_existing_created
    from public.reflection_replies rr
    where rr.client_request_id = p_client_request_id;

    if found and v_existing_id is not null then
      return query select v_existing_id, v_existing_reply, v_existing_created;
      return;
    end if;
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
    reflection_kind, reflection_id, youth_id, admin_id, reply_text, client_request_id
  )
  values (
    p_reflection_kind, p_reflection_id, v_youth_id, auth.uid(), v_reply, p_client_request_id
  )
  on conflict (client_request_id) do nothing
  returning id, public.reflection_replies.created_at
    into v_reply_id, v_created_at;

  if v_reply_id is null and p_client_request_id is not null then
    select rr.id, rr.reply_text, rr.created_at
      into v_existing_id, v_existing_reply, v_existing_created
    from public.reflection_replies rr
    where rr.client_request_id = p_client_request_id;
    return query select v_existing_id, v_existing_reply, v_existing_created;
    return;
  end if;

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

revoke all on function public.admin_reply_to_reflection(text, uuid, text, uuid) from public;
grant execute on function public.admin_reply_to_reflection(text, uuid, text, uuid) to authenticated;

-- ============================================================
-- 2. Extend notifications table for meeting notifications
-- ============================================================
alter table public.notifications
  add column if not exists meeting_id uuid references public.monthly_meetings(id) on delete set null,
  add column if not exists meeting_date date,
  add column if not exists meeting_time time,
  add column if not exists meeting_link text,
  add column if not exists event_key text;

alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (
    type in (
      'resource_added',
      'announcement',
      'reflection_reply',
      'meeting_scheduled',
      'meeting_cancelled',
      'meeting_updated'
    )
  );

create unique index if not exists idx_notifications_user_event_key
  on public.notifications (user_id, event_key)
  where event_key is not null;

-- Keep youths strictly limited to updating read_at only (including new meeting columns)
create or replace function public.protect_notification_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user = 'authenticated' and not public.is_admin() then
    if new.user_id is distinct from old.user_id
       or new.type is distinct from old.type
       or new.title is distinct from old.title
       or new.body is distinct from old.body
       or new.resource_count is distinct from old.resource_count
       or new.resource_ids is distinct from old.resource_ids
       or new.reflection_kind is distinct from old.reflection_kind
       or new.reflection_id is distinct from old.reflection_id
       or new.reply_id is distinct from old.reply_id
       or new.batch_id is distinct from old.batch_id
       or new.announcement_id is distinct from old.announcement_id
       or new.meeting_id is distinct from old.meeting_id
       or new.meeting_date is distinct from old.meeting_date
       or new.meeting_time is distinct from old.meeting_time
       or new.meeting_link is distinct from old.meeting_link
       or new.event_key is distinct from old.event_key
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at
    then
      raise exception 'Only read_at can be updated on notifications.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_notification_fields on public.notifications;
create trigger trg_protect_notification_fields
  before update on public.notifications
  for each row execute function public.protect_notification_fields();

-- Ensure RLS and least-privilege policies remain enabled on public.notifications
alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "notifications_insert_admin" on public.notifications;
create policy "notifications_insert_admin"
  on public.notifications for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "notifications_update_read_own" on public.notifications;
create policy "notifications_update_read_own"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "notifications_delete_admin" on public.notifications;
create policy "notifications_delete_admin"
  on public.notifications for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "require_approved_user" on public.notifications;
create policy "require_approved_user"
  on public.notifications
  as restrictive
  for all
  to authenticated
  using (public.is_approved())
  with check (public.is_approved());

grant select, insert, update, delete on public.notifications to authenticated;

-- ============================================================
-- 3. Trigger: notify approved youths of that batch on meeting create / cancel / time or link update
-- ============================================================
create or replace function public.notify_batch_meeting_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_title text;
  v_event_key text;
  v_minute_bucket text;
begin
  if tg_op = 'INSERT' then
    if new.is_cancelled = true then
      return new;
    end if;
    v_type := 'meeting_scheduled';
  elsif tg_op = 'UPDATE' then
    if coalesce(old.is_cancelled, false) = false and new.is_cancelled = true then
      v_type := 'meeting_cancelled';
    elsif new.is_cancelled = false and (
      new.meeting_link is distinct from old.meeting_link
      or new.meeting_time is distinct from old.meeting_time
    ) then
      v_type := 'meeting_updated';
    else
      return new;
    end if;
  else
    return new;
  end if;

  v_title := coalesce(nullif(trim(new.title), ''), 'Month ' || new.month_number || ' Meeting');
  v_minute_bucket := to_char(now(), 'YYYYMMDDHH24MI');
  v_event_key :=
    'mtg:' || new.id::text || ':' || v_type || ':' ||
    coalesce(new.meeting_date::text, '') || ':' ||
    coalesce(new.meeting_time::text, '') || ':' ||
    coalesce(new.meeting_link, '') || ':' ||
    v_minute_bucket;

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      batch_id,
      meeting_id,
      meeting_date,
      meeting_time,
      meeting_link,
      event_key,
      created_by
    )
    select
      p.id,
      v_type,
      v_title,
      null,
      new.batch_id,
      new.id,
      new.meeting_date,
      new.meeting_time,
      case when v_type = 'meeting_cancelled' then null else new.meeting_link end,
      v_event_key,
      auth.uid()
    from public.profiles p
    where p.batch_id = new.batch_id
      and p.role = 'youth'
      and p.setup_completed = true
      and p.approval_status = 'approved'
    on conflict (user_id, event_key) where event_key is not null do nothing;
  exception when others then
    -- Never block saving a meeting if notification insertion fails
    raise warning '[notify_batch_meeting_change] failed for meeting %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists trg_notify_batch_meeting_change on public.monthly_meetings;
create trigger trg_notify_batch_meeting_change
  after insert or update on public.monthly_meetings
  for each row execute function public.notify_batch_meeting_change();
