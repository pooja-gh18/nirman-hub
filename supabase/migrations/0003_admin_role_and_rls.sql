-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0003: Admin role helpers, RLS policies, and
-- privacy-preserving progress RPCs (counts only; no reflection/letter text).
-- ============================================================

-- 1. Helper to check if the signed-in user is an admin without RLS recursion
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- 2. Batches: admins can create and edit batches
drop policy if exists "batches_insert_admin" on public.batches;
create policy "batches_insert_admin"
  on public.batches for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "batches_update_admin" on public.batches;
create policy "batches_update_admin"
  on public.batches for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3. Pre-workshop items: admins can add, update, and remove items per batch
-- (reflections.preworkshop_item_id uses ON DELETE SET NULL, so removing an item
-- never deletes any youth's saved reflections or points.)
drop policy if exists "preworkshop_insert_admin" on public.preworkshop_items;
create policy "preworkshop_insert_admin"
  on public.preworkshop_items for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "preworkshop_update_admin" on public.preworkshop_items;
create policy "preworkshop_update_admin"
  on public.preworkshop_items for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "preworkshop_delete_admin" on public.preworkshop_items;
create policy "preworkshop_delete_admin"
  on public.preworkshop_items for delete
  to authenticated
  using (public.is_admin());

-- Note: No admin SELECT policies are added to `reflections` or `letters`.
-- Admins can NEVER read reflection text or letters.

-- 4. Secure RPC: Batch-level progress summary (counts only)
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
  videos_count bigint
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
    b.id as batch_id,
    b.name as batch_name,
    b.workshop1_date,
    b.workshop2_date,
    count(distinct p.id) as youth_count,
    count(r.id) as total_completions,
    coalesce(sum(r.points), 0)::bigint as total_points,
    count(r.id) filter (where res.type = 'book') as books_count,
    count(r.id) filter (where res.type = 'movie') as movies_count,
    count(r.id) filter (where res.type = 'article') as articles_count,
    count(r.id) filter (where res.type = 'video') as videos_count
  from public.batches b
  left join public.profiles p
    on p.batch_id = b.id
    and p.role = 'youth'
  left join public.reflections r
    on r.user_id = p.id
  left join public.resources res
    on res.id = r.resource_id
  group by b.id, b.name, b.workshop1_date, b.workshop2_date
  order by b.workshop1_date asc;
end;
$$;

revoke all on function public.admin_get_batch_progress() from public;
grant execute on function public.admin_get_batch_progress() to authenticated;

-- 5. Secure RPC: Individual youth progress for a batch (counts & booleans only)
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
  )
  select
    p.id as user_id,
    p.full_name,
    p.email,
    p.phone,
    p.language,
    p.setup_completed,
    coalesce(ps.planned_count, 0)::bigint as planned_count,
    coalesce(rs.completed_count, 0)::bigint as completed_count,
    coalesce(rs.points, 0)::bigint as points,
    coalesce(rs.books_count, 0)::bigint as books_count,
    coalesce(rs.movies_count, 0)::bigint as movies_count,
    coalesce(rs.articles_count, 0)::bigint as articles_count,
    coalesce(rs.videos_count, 0)::bigint as videos_count,
    exists (select 1 from public.letters l where l.user_id = p.id) as has_written_letter
  from public.profiles p
  left join refl_stats rs on rs.user_id = p.id
  left join plan_stats ps on ps.user_id = p.id
  where p.batch_id = p_batch_id
    and p.role = 'youth'
  order by coalesce(rs.points, 0) desc, coalesce(p.full_name, p.email) asc;
end;
$$;

revoke all on function public.admin_get_youth_progress(uuid) from public;
grant execute on function public.admin_get_youth_progress(uuid) to authenticated;
