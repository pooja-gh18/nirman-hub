-- Migration 0025: Admin approval for new youth accounts
-- Order of operations:
--   1. Add approval columns to public.profiles
--   2. Backfill ALL existing admins and completed accounts as 'approved' BEFORE adding restrictions
--   3. Create public.is_approved() helper
--   4. Update profile protection trigger & RLS (pending user can finish sign-up ONCE, then cannot edit)
--   5. Add AS RESTRICTIVE RLS policies requiring public.is_approved() on all app tables & storage buckets
--   6. Guard every youth-callable SECURITY DEFINER function (keep only sign-up RPCs open)
--   7. Exclude unapproved youths from admin progress, attendance, reflections, notifications, and announcements
--   8. Add admin_get_approval_requests() and admin_set_youth_approval(p_user_id, p_status)

-- 1. Add approval status columns
alter table public.profiles
  add column if not exists approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected')),
  add column if not exists requested_at timestamptz not null default now(),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_profiles_approval_status
  on public.profiles(approval_status, requested_at desc)
  where role = 'youth';

-- 2. BACKFILL FIRST so existing users and admins are never locked out
update public.profiles
set approval_status = 'approved',
    reviewed_at = coalesce(reviewed_at, now())
where role = 'admin' or setup_completed = true;

-- 3. Helper: returns true for admins or approved youths
create or replace function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and (
        p.role = 'admin'
        or (p.role = 'youth' and p.approval_status = 'approved')
      )
  );
$$;

revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to authenticated;

-- 4. Protect approval fields and lock edits for pending/rejected accounts AFTER setup
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    -- Never allow changing role or approval fields
    if new.role is distinct from old.role then
      raise exception 'Users are not allowed to change their role.';
    end if;
    if new.approval_status is distinct from old.approval_status then
      raise exception 'Users are not allowed to change their approval status.';
    end if;
    if new.requested_at is distinct from old.requested_at
       or new.reviewed_at is distinct from old.reviewed_at
       or new.reviewed_by is distinct from old.reviewed_by
    then
      raise exception 'Users are not allowed to change approval metadata.';
    end if;

    -- After sign-up is complete, pending or rejected users cannot edit their profile
    if old.setup_completed = true and old.approval_status <> 'approved' then
      raise exception 'Account is not approved.';
    end if;

    -- Lock batch_id and setup_completed after initial setup
    if old.setup_completed = true and new.batch_id is distinct from old.batch_id then
      raise exception 'Users are not allowed to change their batch after setup.';
    end if;
    if old.setup_completed = true and new.setup_completed is distinct from true then
      raise exception 'Users are not allowed to reset setup_completed.';
    end if;

    -- Stamp requested_at when a brand new user finishes initial sign-up
    if old.setup_completed = false and new.setup_completed = true then
      new.requested_at := now();
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Allow pending user to complete initial sign-up ONCE (setup_completed false -> true),
-- keeping role = 'youth' and approval_status = 'pending'. After that, only approved users or admins can update.
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (
    id = auth.uid()
    and role = 'youth'
    and approval_status = 'pending'
  );

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (
    id = auth.uid()
    and (
      public.is_admin()
      or approval_status = 'approved'
      or (setup_completed = false and approval_status = 'pending')
    )
  )
  with check (
    id = auth.uid()
    and (
      public.is_admin()
      or (
        role = (select p.role from public.profiles p where p.id = auth.uid())
        and approval_status = (select p.approval_status from public.profiles p where p.id = auth.uid())
        and (
          (
            (select p.setup_completed from public.profiles p where p.id = auth.uid()) = false
            and (select p.approval_status from public.profiles p where p.id = auth.uid()) = 'pending'
          )
          or (
            (select p.approval_status from public.profiles p where p.id = auth.uid()) = 'approved'
            and setup_completed = true
            and batch_id is not distinct from (
              select p.batch_id from public.profiles p where p.id = auth.uid()
            )
          )
        )
      )
    )
  );

-- 5. AS RESTRICTIVE RLS policies on every app table so pending/rejected users cannot read or write ANY app data
do $$
declare
  v_table text;
  v_tables text[] := array[
    'batches',
    'resources',
    'resource_sections',
    'preworkshop_items',
    'plan_items',
    'custom_plan_activities',
    'reflections',
    'letters',
    'monthly_meetings',
    'meeting_attendance',
    'meeting_reflections',
    'batch_photos',
    'community_groups',
    'community_group_members',
    'community_messages',
    'community_message_reports',
    'notifications',
    'reflection_replies'
  ];
begin
  foreach v_table in array v_tables loop
    execute format('drop policy if exists "require_approved_user" on public.%I', v_table);
    execute format(
      'create policy "require_approved_user" on public.%I as restrictive for all to authenticated using (public.is_approved()) with check (public.is_approved())',
      v_table
    );
  end loop;
end;
$$;

-- Restrictive storage policies for both buckets (pending/rejected users cannot read, upload, or delete files)
drop policy if exists "storage_require_approved_user" on storage.objects;
create policy "storage_require_approved_user"
  on storage.objects
  as restrictive
  for all
  to authenticated
  using (
    bucket_id not in ('batch-photos', 'profile-media')
    or public.is_approved()
  )
  with check (
    bucket_id not in ('batch-photos', 'profile-media')
    or public.is_approved()
  );

-- 6. Guard EVERY youth-callable SECURITY DEFINER function
-- (get_public_batches and check_signup_availability remain open for /signup)

create or replace function public.has_written_letter()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_approved() and exists (
    select 1 from public.letters where user_id = auth.uid()
  );
$$;

create or replace function public.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_approved() and exists (
    select 1
    from public.community_group_members m
    where m.group_id = p_group_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_group_creator(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_approved() and exists (
    select 1
    from public.community_groups g
    where g.id = p_group_id
      and g.created_by = auth.uid()
  );
$$;

create or replace function public.is_same_batch_youth(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles me
    join public.profiles other on other.id = p_user_id
    where me.id = auth.uid()
      and me.role = 'youth'
      and me.approval_status = 'approved'
      and other.role = 'youth'
      and other.approval_status = 'approved'
      and me.batch_id is not null
      and me.batch_id = other.batch_id
  );
$$;

create or replace function public.get_batchmates()
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  avatar_path text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_approved() then
    return;
  end if;

  return query
  select
    p.id as user_id,
    coalesce(nullif(trim(p.full_name), ''), 'Nirman Youth') as full_name,
    p.avatar_url,
    p.avatar_path
  from public.profiles me
  join public.profiles p on p.batch_id = me.batch_id
  where me.id = auth.uid()
    and me.role = 'youth'
    and me.approval_status = 'approved'
    and me.batch_id is not null
    and p.role = 'youth'
    and p.approval_status = 'approved'
  order by coalesce(p.full_name, '') asc;
end;
$$;

create or replace function public.save_month_plan_batch(
  p_month_number int,
  p_resource_picks jsonb default '[]'::jsonb,
  p_custom_activities jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_w1 date;
  v_item jsonb;
  v_resource_id uuid;
  v_date_text text;
  v_date date;
  v_title text;
  v_details text;
  v_client_key text;
  v_saved_resources int := 0;
  v_saved_custom int := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_approved() then
    raise exception 'Account is not approved';
  end if;

  if public.is_admin() then
    raise exception 'Only youths can save to a 12-month plan';
  end if;

  if p_month_number is null or p_month_number < 1 or p_month_number > 12 then
    raise exception 'Invalid month number';
  end if;

  select b.workshop1_date
    into v_w1
  from public.profiles p
  join public.batches b on b.id = p.batch_id
  where p.id = v_uid;

  if v_w1 is null or (now() at time zone 'Asia/Kolkata')::date < v_w1 then
    raise exception '12-month planning unlocks on your batch Workshop .1 date';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_resource_picks, '[]'::jsonb))
  loop
    v_resource_id := (v_item->>'resourceId')::uuid;
    v_date_text := nullif(trim(coalesce(v_item->>'plannedDate', '')), '');
    v_date := case when v_date_text is null then null else v_date_text::date end;

    if not public.is_date_in_batch_month(v_uid, p_month_number, v_date) then
      raise exception 'DATE_OUT_OF_MONTH: Date % is outside Month %', v_date, p_month_number;
    end if;

    insert into public.plan_items (user_id, resource_id, planned_date, month_number)
    values (v_uid, v_resource_id, v_date, p_month_number)
    on conflict (user_id, resource_id) do update
      set planned_date = excluded.planned_date,
          month_number = excluded.month_number;

    v_saved_resources := v_saved_resources + 1;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_custom_activities, '[]'::jsonb))
  loop
    v_title := trim(coalesce(v_item->>'title', ''));
    v_details := nullif(trim(coalesce(v_item->>'details', '')), '');
    v_date_text := nullif(trim(coalesce(v_item->>'plannedDate', '')), '');
    v_date := case when v_date_text is null then null else v_date_text::date end;
    v_client_key := nullif(trim(coalesce(v_item->>'clientKey', '')), '');

    if char_length(v_title) < 1 or char_length(v_title) > 160 then
      raise exception 'INVALID_TITLE: Each activity needs a title (1-160 characters)';
    end if;

    if not public.is_date_in_batch_month(v_uid, p_month_number, v_date) then
      raise exception 'DATE_OUT_OF_MONTH: Date % is outside Month %', v_date, p_month_number;
    end if;

    if v_client_key is not null then
      insert into public.custom_plan_activities (
        user_id, month_number, title, details, planned_date, client_key
      )
      values (v_uid, p_month_number, v_title, v_details, v_date, v_client_key)
      on conflict (user_id, client_key) where client_key is not null do nothing;
    else
      insert into public.custom_plan_activities (
        user_id, month_number, title, details, planned_date
      )
      values (v_uid, p_month_number, v_title, v_details, v_date);
    end if;

    v_saved_custom := v_saved_custom + 1;
  end loop;

  return jsonb_build_object(
    'savedResources', v_saved_resources,
    'savedCustom', v_saved_custom
  );
end;
$$;

-- 7. Exclude pending & rejected youths from admin progress, attendance, reflections, notifications, and announcements

drop function if exists public.admin_get_batch_progress();
create or replace function public.admin_get_batch_progress()
returns table (
  batch_id uuid,
  batch_name text,
  workshop1_date date,
  workshop2_date date,
  youth_count bigint,
  total_completions bigint,
  custom_count bigint,
  section_counts jsonb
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
  with youth_by_batch as (
    select p.batch_id, count(p.id) as youth_count
    from public.profiles p
    where p.role = 'youth' and p.approval_status = 'approved' and p.batch_id is not null
    group by p.batch_id
  ),
  refl_by_batch as (
    select p.batch_id, count(r.id) as completions
    from public.profiles p
    join public.reflections r on r.user_id = p.id
    where p.role = 'youth' and p.approval_status = 'approved' and p.batch_id is not null
    group by p.batch_id
  ),
  sec_by_batch as (
    select p.batch_id, res.section_id, count(r.id) as cnt
    from public.profiles p
    join public.reflections r on r.user_id = p.id
    join public.resources res on res.id = r.resource_id
    where p.role = 'youth' and p.approval_status = 'approved' and p.batch_id is not null
    group by p.batch_id, res.section_id
  ),
  sec_json as (
    select sb.batch_id, jsonb_object_agg(sb.section_id::text, sb.cnt) as counts
    from sec_by_batch sb
    group by sb.batch_id
  ),
  custom_by_batch as (
    select p.batch_id, count(c.id) filter (where c.completed_at is not null) as completed_custom
    from public.profiles p
    join public.custom_plan_activities c on c.user_id = p.id
    where p.role = 'youth' and p.approval_status = 'approved' and p.batch_id is not null
    group by p.batch_id
  )
  select
    b.id as batch_id,
    b.name as batch_name,
    b.workshop1_date,
    b.workshop2_date,
    coalesce(yb.youth_count, 0)::bigint as youth_count,
    (coalesce(rb.completions, 0) + coalesce(cb.completed_custom, 0))::bigint as total_completions,
    coalesce(cb.completed_custom, 0)::bigint as custom_count,
    coalesce(sj.counts, '{}'::jsonb) as section_counts
  from public.batches b
  left join youth_by_batch yb on yb.batch_id = b.id
  left join refl_by_batch rb on rb.batch_id = b.id
  left join sec_json sj on sj.batch_id = b.id
  left join custom_by_batch cb on cb.batch_id = b.id
  order by b.workshop1_date asc;
end;
$$;

revoke all on function public.admin_get_batch_progress() from public;
grant execute on function public.admin_get_batch_progress() to authenticated;

drop function if exists public.admin_get_youth_progress(uuid);
create or replace function public.admin_get_youth_progress(p_batch_id uuid)
returns table (
  user_id uuid,
  full_name text,
  email text,
  phone text,
  language text,
  setup_completed boolean,
  planned_count bigint,
  completed_count bigint,
  custom_count bigint,
  section_counts jsonb,
  has_written_letter boolean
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
  with refl_stats as (
    select r.user_id, count(r.id) as completed_count
    from public.reflections r
    group by r.user_id
  ),
  sec_stats as (
    select r.user_id, res.section_id, count(r.id) as cnt
    from public.reflections r
    join public.resources res on res.id = r.resource_id
    group by r.user_id, res.section_id
  ),
  sec_json as (
    select ss.user_id, jsonb_object_agg(ss.section_id::text, ss.cnt) as counts
    from sec_stats ss
    group by ss.user_id
  ),
  plan_stats as (
    select pi.user_id, count(pi.id) as planned_count
    from public.plan_items pi
    group by pi.user_id
  ),
  custom_stats as (
    select
      c.user_id,
      count(c.id) as planned_custom,
      count(c.id) filter (where c.completed_at is not null) as completed_custom
    from public.custom_plan_activities c
    group by c.user_id
  )
  select
    p.id as user_id,
    coalesce(nullif(trim(p.full_name), ''), p.email, 'Nirman Youth') as full_name,
    coalesce(p.email, '') as email,
    coalesce(p.phone, '') as phone,
    coalesce(p.language, 'en') as language,
    coalesce(p.setup_completed, false) as setup_completed,
    (coalesce(ps.planned_count, 0) + coalesce(cs.planned_custom, 0))::bigint as planned_count,
    (coalesce(rs.completed_count, 0) + coalesce(cs.completed_custom, 0))::bigint as completed_count,
    coalesce(cs.completed_custom, 0)::bigint as custom_count,
    coalesce(sj.counts, '{}'::jsonb) as section_counts,
    exists (select 1 from public.letters l where l.user_id = p.id) as has_written_letter
  from public.profiles p
  left join refl_stats rs on rs.user_id = p.id
  left join sec_json sj on sj.user_id = p.id
  left join plan_stats ps on ps.user_id = p.id
  left join custom_stats cs on cs.user_id = p.id
  where p.batch_id = p_batch_id
    and p.role = 'youth'
    and p.approval_status = 'approved'
  order by (coalesce(rs.completed_count, 0) + coalesce(cs.completed_custom, 0)) desc,
           coalesce(p.full_name, p.email) asc;
end;
$$;

revoke all on function public.admin_get_youth_progress(uuid) from public;
grant execute on function public.admin_get_youth_progress(uuid) to authenticated;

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
    count(a.id) filter (where p.role = 'youth' and p.approval_status = 'approved') as attendee_count,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'user_id', p.id,
          'full_name', coalesce(nullif(trim(p.full_name), ''), p.email, 'Nirman Youth'),
          'attended_at', a.attended_at
        )
        order by a.attended_at desc
      ) filter (where a.id is not null and p.role = 'youth' and p.approval_status = 'approved'),
      '[]'::jsonb
    ) as attendees
  from public.monthly_meetings m
  left join public.meeting_attendance a on a.meeting_id = m.id
  left join public.profiles p on p.id = a.user_id
  where m.batch_id = p_batch_id
  group by m.id, m.month_number, m.meeting_date, m.meeting_time, m.meeting_link,
           m.reflection_question_en, m.reflection_question_hi, m.reflection_question_mr
  order by m.month_number asc;
end;
$$;

revoke all on function public.admin_get_batch_meeting_attendance(uuid) from public;
grant execute on function public.admin_get_batch_meeting_attendance(uuid) to authenticated;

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
    ('Month ' || m.month_number || ' Meeting')::text as resource_title,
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

create or replace function public.admin_send_announcement(
  p_batch_id uuid,
  p_title text,
  p_body text,
  p_client_request_id uuid default null
)
returns table (
  announcement_id uuid,
  recipient_count int,
  already_sent boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_ann_id uuid;
  v_count int := 0;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required.';
  end if;

  if char_length(v_title) < 1 or char_length(v_title) > 120 then
    raise exception 'Title must be between 1 and 120 characters.';
  end if;

  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters.';
  end if;

  if p_batch_id is not null and not exists (select 1 from public.batches where id = p_batch_id) then
    raise exception 'Selected batch not found.';
  end if;

  if p_client_request_id is not null then
    select a.id, a.recipient_count
      into v_ann_id, v_count
    from public.announcements a
    where a.client_request_id = p_client_request_id;

    if v_ann_id is not null then
      return query select v_ann_id, v_count, true;
      return;
    end if;
  end if;

  insert into public.announcements (
    client_request_id, batch_id, title, body, created_by
  )
  values (
    p_client_request_id, p_batch_id, v_title, v_body, auth.uid()
  )
  on conflict (client_request_id) do nothing
  returning id into v_ann_id;

  if v_ann_id is null and p_client_request_id is not null then
    select a.id, a.recipient_count
      into v_ann_id, v_count
    from public.announcements a
    where a.client_request_id = p_client_request_id;

    return query select v_ann_id, coalesce(v_count, 0), true;
    return;
  end if;

  insert into public.notifications (
    user_id, type, title, body, batch_id, announcement_id, created_by
  )
  select
    p.id, 'announcement', v_title, v_body, p_batch_id, v_ann_id, auth.uid()
  from public.profiles p
  where p.role = 'youth'
    and p.setup_completed = true
    and p.approval_status = 'approved'
    and (p_batch_id is null or p.batch_id = p_batch_id);

  get diagnostics v_count = row_count;

  update public.announcements
  set recipient_count = v_count
  where id = v_ann_id;

  return query select v_ann_id, v_count, false;
end;
$$;

revoke all on function public.admin_send_announcement(uuid, text, text, uuid) from public;
grant execute on function public.admin_send_announcement(uuid, text, text, uuid) to authenticated;

create or replace function public.admin_notify_new_resource(p_resource_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_is_archived boolean;
  v_section_active boolean;
  v_affected int := 0;
  v_youth record;
  v_existing_id uuid;
  v_existing_count int;
  v_existing_ids uuid[];
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required.';
  end if;

  select r.title, r.is_archived, s.is_active
    into v_title, v_is_archived, v_section_active
  from public.resources r
  join public.resource_sections s on s.id = r.section_id
  where r.id = p_resource_id;

  if v_title is null or v_is_archived is true or v_section_active is not true then
    return 0;
  end if;

  for v_youth in
    select p.id
    from public.profiles p
    where p.role = 'youth'
      and p.setup_completed = true
      and p.approval_status = 'approved'
  loop
    select n.id, n.resource_count, coalesce(n.resource_ids, '{}'::uuid[])
      into v_existing_id, v_existing_count, v_existing_ids
    from public.notifications n
    where n.user_id = v_youth.id
      and n.type = 'resource_added'
      and n.read_at is null
      and n.created_at >= now() - interval '10 minutes'
    order by n.created_at desc
    limit 1;

    if v_existing_id is not null then
      if not (p_resource_id = any(v_existing_ids)) then
        update public.notifications
        set
          resource_count = v_existing_count + 1,
          resource_ids = array_append(v_existing_ids, p_resource_id),
          title = (v_existing_count + 1)::text || ' new resources added',
          body = v_title,
          created_at = now()
        where id = v_existing_id;
        v_affected := v_affected + 1;
      end if;
    else
      insert into public.notifications (
        user_id, type, title, body, resource_count, resource_ids, created_by
      )
      values (
        v_youth.id, 'resource_added', v_title, null, 1, array[p_resource_id], auth.uid()
      );
      v_affected := v_affected + 1;
    end if;
  end loop;

  return v_affected;
end;
$$;

revoke all on function public.admin_notify_new_resource(uuid) from public;
grant execute on function public.admin_notify_new_resource(uuid) to authenticated;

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
    select mr.user_id, ('Month ' || m.month_number || ' Meeting')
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

-- 8. Admin RPCs for Requests page
drop function if exists public.admin_get_approval_requests();
create or replace function public.admin_get_approval_requests()
returns table (
  user_id uuid,
  full_name text,
  email text,
  phone text,
  batch_name text,
  approval_status text,
  requested_at timestamptz,
  reviewed_at timestamptz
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
    p.id as user_id,
    coalesce(nullif(trim(p.full_name), ''), p.email, 'Nirman Youth') as full_name,
    coalesce(p.email, '') as email,
    coalesce(p.phone, '') as phone,
    coalesce(b.name, 'No batch') as batch_name,
    p.approval_status,
    coalesce(p.requested_at, p.created_at) as requested_at,
    p.reviewed_at
  from public.profiles p
  left join public.batches b on b.id = p.batch_id
  where p.role = 'youth'
    and p.setup_completed = true
    and p.approval_status in ('pending', 'rejected')
  order by
    case when p.approval_status = 'pending' then 0 else 1 end,
    coalesce(p.requested_at, p.created_at) desc;
end;
$$;

revoke all on function public.admin_get_approval_requests() from public;
grant execute on function public.admin_get_approval_requests() to authenticated;

create or replace function public.admin_set_youth_approval(
  p_user_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required.';
  end if;

  if p_status not in ('approved', 'rejected') then
    raise exception 'Status must be approved or rejected.';
  end if;

  update public.profiles
  set approval_status = p_status,
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      updated_at = now()
  where id = p_user_id
    and role = 'youth'
    and setup_completed = true;

  if not found then
    raise exception 'Completed youth account not found.';
  end if;
end;
$$;

revoke all on function public.admin_set_youth_approval(uuid, text) from public;
grant execute on function public.admin_set_youth_approval(uuid, text) to authenticated;
