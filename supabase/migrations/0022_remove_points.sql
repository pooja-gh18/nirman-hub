-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0022: Remove points from app & database functions
-- without deleting any user data.
-- 1. Make reflections.points optional (drop NOT NULL & CHECK) so
--    completing an activity works without supplying points.
-- 2. Drop & recreate admin_get_batch_progress() and
--    admin_get_youth_progress(uuid) without points columns.
-- ============================================================

-- 1. Relax reflections.points so inserts/updates need not provide it (existing rows preserved)
alter table public.reflections
  alter column points drop not null;

alter table public.reflections
  alter column points drop default;

do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.reflections'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ~* '\ypoints\y'
  loop
    execute format('alter table public.reflections drop constraint if exists %I', v_con.conname);
  end loop;
end $$;

-- 2. Drop & recreate admin_get_batch_progress() without total_points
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
    where p.role = 'youth' and p.batch_id is not null
    group by p.batch_id
  ),
  refl_by_batch as (
    select
      p.batch_id,
      count(r.id) as completions
    from public.profiles p
    join public.reflections r on r.user_id = p.id
    where p.role = 'youth' and p.batch_id is not null
    group by p.batch_id
  ),
  sec_by_batch as (
    select
      p.batch_id,
      res.section_id,
      count(r.id) as cnt
    from public.profiles p
    join public.reflections r on r.user_id = p.id
    join public.resources res on res.id = r.resource_id
    where p.role = 'youth' and p.batch_id is not null
    group by p.batch_id, res.section_id
  ),
  sec_json as (
    select
      sb.batch_id,
      jsonb_object_agg(sb.section_id::text, sb.cnt) as counts
    from sec_by_batch sb
    group by sb.batch_id
  ),
  custom_by_batch as (
    select
      p.batch_id,
      count(c.id) filter (where c.completed_at is not null) as completed_custom
    from public.profiles p
    join public.custom_plan_activities c on c.user_id = p.id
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

-- 3. Drop & recreate admin_get_youth_progress(uuid) without points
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
    select
      r.user_id,
      count(r.id) as completed_count
    from public.reflections r
    group by r.user_id
  ),
  sec_stats as (
    select
      r.user_id,
      res.section_id,
      count(r.id) as cnt
    from public.reflections r
    join public.resources res on res.id = r.resource_id
    group by r.user_id, res.section_id
  ),
  sec_json as (
    select
      ss.user_id,
      jsonb_object_agg(ss.section_id::text, ss.cnt) as counts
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
    p.full_name,
    p.email,
    p.phone,
    p.language,
    p.setup_completed,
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
  order by (coalesce(rs.completed_count, 0) + coalesce(cs.completed_custom, 0)) desc,
           coalesce(p.full_name, p.email) asc;
end;
$$;

revoke all on function public.admin_get_youth_progress(uuid) from public;
grant execute on function public.admin_get_youth_progress(uuid) to authenticated;
