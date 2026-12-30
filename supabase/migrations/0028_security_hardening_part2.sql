-- Migration 0028: Security hardening (Part 2)
-- Fixes:
--   1. profile_media_select_batchmate_avatar: require other.approval_status = 'approved'
--   2. Revoke direct anon/authenticated EXECUTE on check_signup_availability (moved behind server API route)
--   3. DB CHECK length limits (NOT VALID for safety on existing rows)
--   4. Simple DB rate limits (30 msgs/min, 5 groups/day, 10 reports/hr) with friendly error codes
--   5. plan_items timing guard on INSERT (undated items & existing updates/completions continue to work)
--   6. Optional idempotency key (client_request_id) on reflection_replies + admin_reply_to_reflection

-- 1. Storage policy: approved youths can only view avatars of APPROVED batchmates
drop policy if exists "profile_media_select_batchmate_avatar" on storage.objects;
create policy "profile_media_select_batchmate_avatar"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(storage.objects.name))[2] is null
    and storage.objects.name like '%/avatar-%'
    and exists (
      select 1
      from public.profiles me
      join public.profiles other
        on other.id::text = (storage.foldername(storage.objects.name))[1]
      where me.id = auth.uid()
        and me.role = 'youth'
        and me.approval_status = 'approved'
        and other.role = 'youth'
        and other.approval_status = 'approved'
        and me.batch_id is not null
        and me.batch_id = other.batch_id
    )
  );

-- 2. Revoke direct public/anon/authenticated access to check_signup_availability
-- (Now called only from server route /api/signup/check-availability using service_role)
revoke all on function public.check_signup_availability(text, text, text, uuid) from public;
revoke execute on function public.check_signup_availability(text, text, text, uuid) from anon;
revoke execute on function public.check_signup_availability(text, text, text, uuid) from authenticated;
grant execute on function public.check_signup_availability(text, text, text, uuid) to service_role;

-- 3. DB CHECK length constraints (NOT VALID so legacy rows never block migration)
alter table public.community_groups
  drop constraint if exists community_groups_name_length_check;
alter table public.community_groups
  add constraint community_groups_name_length_check
  check (char_length(trim(name)) between 2 and 60) not valid;

alter table public.batch_photos
  drop constraint if exists batch_photos_caption_length_check;
alter table public.batch_photos
  add constraint batch_photos_caption_length_check
  check (caption is null or char_length(caption) <= 300) not valid;

alter table public.community_message_reports
  drop constraint if exists community_message_reports_reason_length_check;
alter table public.community_message_reports
  add constraint community_message_reports_reason_length_check
  check (char_length(reason) <= 300) not valid;

-- 4. Simple DB rate limits with friendly error messages
create or replace function public.enforce_message_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent int;
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    select count(*)
      into v_recent
    from public.community_messages m
    where m.sender_id = new.sender_id
      and m.created_at >= now() - interval '1 minute';

    if v_recent >= 30 then
      raise exception 'RATE_LIMIT_MESSAGES: You are sending messages too quickly. Please wait a minute and try again.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_message_rate_limit on public.community_messages;
create trigger trg_enforce_message_rate_limit
  before insert on public.community_messages
  for each row execute function public.enforce_message_rate_limit();

create or replace function public.enforce_group_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent int;
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    select count(*)
      into v_recent
    from public.community_groups g
    where g.created_by = new.created_by
      and g.created_at >= now() - interval '1 day';

    if v_recent >= 5 then
      raise exception 'RATE_LIMIT_GROUPS: You can create up to 5 groups per day. Please try again tomorrow.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_group_rate_limit on public.community_groups;
create trigger trg_enforce_group_rate_limit
  before insert on public.community_groups
  for each row execute function public.enforce_group_rate_limit();

create or replace function public.enforce_report_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent int;
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    select count(*)
      into v_recent
    from public.community_message_reports r
    where r.reporter_id = new.reporter_id
      and r.created_at >= now() - interval '1 hour';

    if v_recent >= 10 then
      raise exception 'RATE_LIMIT_REPORTS: You have submitted several reports recently. Please wait a bit before reporting again.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_report_rate_limit on public.community_message_reports;
create trigger trg_enforce_report_rate_limit
  before insert on public.community_message_reports
  for each row execute function public.enforce_report_rate_limit();

-- 5. plan_items INSERT timing guard (allows undated items & existing updates/completions)
create or replace function public.enforce_plan_item_timing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_w1 date;
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    select b.workshop1_date
      into v_w1
    from public.profiles p
    join public.batches b on b.id = p.batch_id
    where p.id = new.user_id;

    if v_w1 is null or (now() at time zone 'Asia/Kolkata')::date < v_w1 then
      raise exception 'PLAN_LOCKED_BEFORE_W1: 12-month planning unlocks on your batch Workshop .1 date.';
    end if;

    if new.planned_date is not null and not public.is_date_in_batch_month(new.user_id, new.month_number, new.planned_date) then
      raise exception 'DATE_OUT_OF_MONTH: Chosen date is outside the selected plan month.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_plan_item_timing on public.plan_items;
create trigger trg_enforce_plan_item_timing
  before insert on public.plan_items
  for each row execute function public.enforce_plan_item_timing();

-- 6. Optional idempotency key on reflection_replies
alter table public.reflection_replies
  add column if not exists client_request_id uuid unique;

drop function if exists public.admin_reply_to_reflection(text, uuid, text);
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

  -- Idempotency guard for repeated taps
  if p_client_request_id is not null then
    select rr.id, rr.reply_text, rr.created_at
      into v_reply_id, v_reply, v_created_at
    from public.reflection_replies rr
    where rr.client_request_id = p_client_request_id;

    if v_reply_id is not null then
      return query select v_reply_id, v_reply, v_created_at;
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
      into v_reply_id, v_reply, v_created_at
    from public.reflection_replies rr
    where rr.client_request_id = p_client_request_id;
    return query select v_reply_id, v_reply, v_created_at;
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
