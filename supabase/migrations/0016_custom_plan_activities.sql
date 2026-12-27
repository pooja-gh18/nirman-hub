-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0016: Custom plan activities ("My activities"),
-- strict Month 1-12 date-range RLS (Month 1 >= workshop1_date),
-- atomic save_month_plan_batch RPC (all-or-nothing + idempotent),
-- and updated admin progress & reflection RPCs.
-- ============================================================

-- 1. Helper: validates that p_date falls inside the user's batch Month N (1..12).
--    For Month 1, dates before workshop1_date are rejected.
create or replace function public.is_date_in_batch_month(
  p_user_id uuid,
  p_month_number int,
  p_date date
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_w1 date;
  v_month_start date;
  v_month_end date;
  v_effective_start date;
begin
  if p_month_number is null or p_month_number < 1 or p_month_number > 12 or p_date is null then
    return false;
  end if;

  select b.workshop1_date
    into v_w1
  from public.profiles p
  join public.batches b on b.id = p.batch_id
  where p.id = p_user_id;

  if v_w1 is null then
    return false;
  end if;

  v_month_start := (date_trunc('month', v_w1) + make_interval(months => p_month_number - 1))::date;
  v_month_end := (v_month_start + interval '1 month' - interval '1 day')::date;
  v_effective_start := case when p_month_number = 1 then greatest(v_month_start, v_w1) else v_month_start end;

  return p_date >= v_effective_start and p_date <= v_month_end;
end;
$$;

revoke all on function public.is_date_in_batch_month(uuid, int, date) from public;
grant execute on function public.is_date_in_batch_month(uuid, int, date) to authenticated;

-- 2. Custom plan activities table (0 points, counts in completed progress)
create table if not exists public.custom_plan_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  month_number int not null check (month_number between 1 and 12),
  title text not null check (char_length(trim(title)) between 1 and 160),
  details text,
  planned_date date not null,
  reflection_content text,
  completed_at timestamptz,
  client_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_plan_activities_completion_requires_reflection
    check (
      completed_at is null
      or char_length(trim(coalesce(reflection_content, ''))) >= 3
    )
);

create unique index if not exists idx_custom_plan_activities_user_client_key
  on public.custom_plan_activities(user_id, client_key)
  where client_key is not null;

create index if not exists idx_custom_plan_activities_user_date
  on public.custom_plan_activities(user_id, planned_date);

alter table public.custom_plan_activities enable row level security;

-- Youths read only their own; admins read all (read-only)
drop policy if exists "custom_plan_activities_select" on public.custom_plan_activities;
create policy "custom_plan_activities_select"
  on public.custom_plan_activities for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- Youths insert only their own, from workshop1_date onward, inside the month's range
drop policy if exists "custom_plan_activities_insert" on public.custom_plan_activities;
create policy "custom_plan_activities_insert"
  on public.custom_plan_activities for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and not public.is_admin()
    and completed_at is null
    and exists (
      select 1
      from public.profiles p
      join public.batches b on b.id = p.batch_id
      where p.id = auth.uid()
        and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
    )
    and public.is_date_in_batch_month(auth.uid(), month_number, planned_date)
  );

-- IMPORTANT: completed_at IS NULL is ONLY in USING (not in WITH CHECK),
-- so completing an activity succeeds while editing already-completed rows is blocked.
drop policy if exists "custom_plan_activities_update" on public.custom_plan_activities;
create policy "custom_plan_activities_update"
  on public.custom_plan_activities for update
  to authenticated
  using (
    auth.uid() = user_id
    and completed_at is null
  )
  with check (
    auth.uid() = user_id
    and public.is_date_in_batch_month(auth.uid(), month_number, planned_date)
  );

-- Youths can delete only their own incomplete activities
drop policy if exists "custom_plan_activities_delete" on public.custom_plan_activities;
create policy "custom_plan_activities_delete"
  on public.custom_plan_activities for delete
  to authenticated
  using (
    auth.uid() = user_id
    and completed_at is null
  );

-- 3. Atomic all-or-nothing RPC for "Save to Month N"
--    If any resource pick or custom activity is invalid, the entire transaction rolls back.
--    Uses upsert / client_key so retries never create duplicates.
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

  -- Save picked resources
  for v_item in select * from jsonb_array_elements(coalesce(p_resource_picks, '[]'::jsonb))
  loop
    v_resource_id := (v_item->>'resourceId')::uuid;
    v_date := (v_item->>'plannedDate')::date;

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

  -- Save custom activities
  for v_item in select * from jsonb_array_elements(coalesce(p_custom_activities, '[]'::jsonb))
  loop
    v_title := trim(coalesce(v_item->>'title', ''));
    v_details := nullif(trim(coalesce(v_item->>'details', '')), '');
    v_date := (v_item->>'plannedDate')::date;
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
    'saved_resources', v_saved_resources,
    'saved_custom', v_saved_custom
  );
end;
$$;

revoke all on function public.save_month_plan_batch(int, jsonb, jsonb) from public;
grant execute on function public.save_month_plan_batch(int, jsonb, jsonb) to authenticated;

-- 4. Update admin_get_batch_progress to include completed custom activities (no points added)
drop function if exists public.admin_get_batch_progress();
create or replace function public.admin_get_batch_progress()
returns table (
  batch_id uuid,
  batch_name text,
  workshop1_date date,
  workshop2_date date,
  youth_count bigint,
  total_completions bigint,
  total_points bigint,
  books_count bigint,
  movies_count bigint,
  articles_count bigint,
  videos_count bigint,
  custom_count bigint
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
  with refl_by_batch as (
    select
      p.batch_id,
      count(r.id) as completions,
      coalesce(sum(r.points), 0)::bigint as points,
      count(r.id) filter (where res.type = 'book') as books_count,
      count(r.id) filter (where res.type = 'movie') as movies_count,
      count(r.id) filter (where res.type = 'article') as articles_count,
      count(r.id) filter (where res.type = 'video') as videos_count
    from public.profiles p
    join public.reflections r on r.user_id = p.id
    join public.resources res on res.id = r.resource_id
    where p.role = 'youth' and p.batch_id is not null
    group by p.batch_id
  ),
  custom_by_batch as (
    select
      p.batch_id,
      count(c.id) filter (where c.completed_at is not null) as completed_custom
    from public.profiles p
    join public.custom_plan_activities c on c.user_id = p.id
    where p.role = 'youth' and p.batch_id is not null
    group by p.batch_id
  ),
  youth_by_batch as (
    select
      p.batch_id,
      count(p.id) as youth_count
    from public.profiles p
    where p.role = 'youth' and p.batch_id is not null
    group by p.batch_id
  )
  select
    b.id as batch_id,
    b.name as batch_name,
    b.workshop1_date,
    b.workshop2_date,
    coalesce(yb.youth_count, 0)::bigint as youth_count,
    (coalesce(rb.completions, 0) + coalesce(cb.completed_custom, 0))::bigint as total_completions,
    coalesce(rb.points, 0)::bigint as total_points,
    coalesce(rb.books_count, 0)::bigint as books_count,
    coalesce(rb.movies_count, 0)::bigint as movies_count,
    coalesce(rb.articles_count, 0)::bigint as articles_count,
    coalesce(rb.videos_count, 0)::bigint as videos_count,
    coalesce(cb.completed_custom, 0)::bigint as custom_count
  from public.batches b
  left join youth_by_batch yb on yb.batch_id = b.id
  left join refl_by_batch rb on rb.batch_id = b.id
  left join custom_by_batch cb on cb.batch_id = b.id
  order by b.workshop1_date asc;
end;
$$;

revoke all on function public.admin_get_batch_progress() from public;
grant execute on function public.admin_get_batch_progress() to authenticated;

-- 5. Update admin_get_youth_progress to include custom activities (counts only, 0 points)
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
  points bigint,
  books_count bigint,
  movies_count bigint,
  articles_count bigint,
  videos_count bigint,
  custom_count bigint,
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
    select
      r.user_id,
      count(r.id) as completed_count,
      coalesce(sum(r.points), 0)::bigint as points,
      count(r.id) filter (where res.type = 'book') as books_count,
      count(r.id) filter (where res.type = 'movie') as movies_count,
      count(r.id) filter (where res.type = 'article') as articles_count,
      count(r.id) filter (where res.type = 'video') as videos_count
    from public.reflections r
    join public.resources res on res.id = r.resource_id
    group by r.user_id
  ),
  plan_stats as (
    select
      pi.user_id,
      count(pi.id) as planned_count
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
    p.full_name,
    p.email,
    p.phone,
    p.language,
    p.setup_completed,
    (coalesce(ps.planned_count, 0) + coalesce(cs.planned_custom, 0))::bigint as planned_count,
    (coalesce(rs.completed_count, 0) + coalesce(cs.completed_custom, 0))::bigint as completed_count,
    coalesce(rs.points, 0)::bigint as points,
    coalesce(rs.books_count, 0)::bigint as books_count,
    coalesce(rs.movies_count, 0)::bigint as movies_count,
    coalesce(rs.articles_count, 0)::bigint as articles_count,
    coalesce(rs.videos_count, 0)::bigint as videos_count,
    coalesce(cs.completed_custom, 0)::bigint as custom_count,
    exists (select 1 from public.letters l where l.user_id = p.id) as has_written_letter
  from public.profiles p
  left join refl_stats rs on rs.user_id = p.id
  left join plan_stats ps on ps.user_id = p.id
  left join custom_stats cs on cs.user_id = p.id
  where p.batch_id = p_batch_id
    and p.role = 'youth'
  order by coalesce(rs.points, 0) desc, coalesce(p.full_name, p.email) asc;
end;
$$;

revoke all on function public.admin_get_youth_progress(uuid) from public;
grant execute on function public.admin_get_youth_progress(uuid) to authenticated;

-- 6. Update admin_get_youth_reflections to include completed custom activities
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

  union all

  select
    c.id as reflection_id,
    'custom'::text as kind,
    c.title as resource_title,
    'custom'::text as resource_type,
    c.details as question,
    c.reflection_content as content,
    c.completed_at
  from public.custom_plan_activities c
  join public.profiles p on p.id = c.user_id
  where c.user_id = p_user_id
    and p.role = 'youth'
    and c.completed_at is not null

  order by completed_at desc;
end;
$$;

revoke all on function public.admin_get_youth_reflections(uuid) from public;
grant execute on function public.admin_get_youth_reflections(uuid) to authenticated;
