-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0020: Admin-managed Resource Sections & Resources
-- 1. Creates resource_sections (no hard-coded names/types in app).
-- 2. Seeds Book, Movie, Article, Video and links existing resources.
-- 3. Drops NOT NULL and CHECK constraints on resources.type so items
--    in brand-new sections can be saved freely.
-- 4. Adds content_type ('action' | 'question' | 'link'), instructions,
--    is_archived, and https:// check (NOT VALID for legacy safety).
-- 5. Prevents changing content_type on used items and prevents deleting
--    sections that still contain items (ON DELETE RESTRICT).
-- 6. DB trigger fills reflections.question_snapshot from resources.title
--    (never trusting client input) and locks it on UPDATE.
-- 7. RLS lets youths read hidden sections/archived items ONLY if already
--    in their plan, batch pre-workshop list, or reflections.
-- 8. Drops & recreates admin progress/reflection RPCs with dynamic
--    per-section counts (no hard-coded Book/Movie/Article/Video logic).
-- ============================================================

-- 1. resource_sections table
create table if not exists public.resource_sections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null check (char_length(trim(name_en)) between 1 and 60),
  name_hi text,
  name_mr text,
  icon text not null default 'book' check (
    icon in (
      'book', 'movie', 'article', 'video',
      'question', 'action', 'compass', 'heart',
      'leaf', 'lightbulb', 'users', 'sparkles'
    )
  ),
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Seed the 4 initial sections
insert into public.resource_sections (slug, name_en, name_hi, name_mr, icon, sort_order, is_active)
values
  ('book', 'Book', 'पुस्तक', 'पुस्तक', 'book', 1, true),
  ('movie', 'Movie', 'फ़िल्म', 'चित्रपट', 'movie', 2, true),
  ('article', 'Article', 'लेख', 'लेख', 'article', 3, true),
  ('video', 'Video', 'वीडियो', 'व्हिडिओ', 'video', 4, true)
on conflict (slug) do nothing;

-- 2. Extend resources table
alter table public.resources
  add column if not exists section_id uuid references public.resource_sections(id) on delete restrict,
  add column if not exists content_type text not null default 'link',
  add column if not exists instructions text,
  add column if not exists is_archived boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

-- Backfill section_id from legacy resources.type
update public.resources r
set section_id = s.id
from public.resource_sections s
where r.section_id is null
  and lower(trim(coalesce(r.type, ''))) = s.slug;

-- Fallback any unknown legacy row to first section so NOT NULL succeeds cleanly
update public.resources r
set section_id = (
  select id from public.resource_sections order by sort_order asc, created_at asc limit 1
)
where r.section_id is null;

alter table public.resources
  alter column section_id set not null;

-- Remove NOT NULL and ANY CHECK constraints on legacy resources.type
alter table public.resources
  alter column type drop not null;

do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.resources'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ~* '\ytype\y'
      and pg_get_constraintdef(oid) !~* '\ycontent_type\y'
  loop
    execute format('alter table public.resources drop constraint if exists %I', v_con.conname);
  end loop;
end $$;

-- Drop legacy unique (type, title) if present and replace with (section_id, title)
alter table public.resources
  drop constraint if exists resources_type_title_unique;

create unique index if not exists idx_resources_section_title_unique
  on public.resources (section_id, lower(trim(title)));

alter table public.resources
  drop constraint if exists resources_content_type_check;

alter table public.resources
  add constraint resources_content_type_check
  check (content_type in ('action', 'question', 'link'));

alter table public.resources
  drop constraint if exists resources_link_https_check;

alter table public.resources
  add constraint resources_link_https_check
  check (link is null or trim(link) = '' or link ~ '^https://') not valid;

create index if not exists idx_resources_section_id on public.resources(section_id);

-- 3. Prevent changing content_type once a resource is used anywhere
create or replace function public.is_resource_used(p_resource_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.plan_items where resource_id = p_resource_id)
      or exists (select 1 from public.preworkshop_items where resource_id = p_resource_id)
      or exists (select 1 from public.reflections where resource_id = p_resource_id);
$$;

revoke all on function public.is_resource_used(uuid) from public;
grant execute on function public.is_resource_used(uuid) to authenticated;

create or replace function public.protect_used_resource_content_type()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.content_type is distinct from old.content_type
     and public.is_resource_used(old.id) then
    raise exception 'USED_RESOURCE_TYPE_LOCKED: Cannot change content type of an item already used by youths.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_used_resource_content_type on public.resources;
create trigger trg_protect_used_resource_content_type
  before update on public.resources
  for each row execute function public.protect_used_resource_content_type();

-- 4. reflections.question_snapshot filled ONLY by the DB from resources.title
alter table public.reflections
  add column if not exists question_snapshot text;

create or replace function public.fill_reflection_question_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_content_type text;
  v_title text;
begin
  if tg_op = 'INSERT' then
    select r.content_type, r.title
      into v_content_type, v_title
    from public.resources r
    where r.id = new.resource_id;

    if v_content_type = 'question' then
      new.question_snapshot := v_title;
    else
      new.question_snapshot := null;
    end if;
  elsif tg_op = 'UPDATE' then
    -- Always keep the exact question as it was when first answered
    new.question_snapshot := old.question_snapshot;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_fill_reflection_question_snapshot on public.reflections;
create trigger trg_fill_reflection_question_snapshot
  before insert or update on public.reflections
  for each row execute function public.fill_reflection_question_snapshot();

-- 5. RLS for resource_sections
alter table public.resource_sections enable row level security;

drop policy if exists "resource_sections_select" on public.resource_sections;
create policy "resource_sections_select"
  on public.resource_sections for select
  to authenticated
  using (
    is_active = true
    or public.is_admin()
    or exists (
      select 1
      from public.resources r
      where r.section_id = resource_sections.id
        and (
          exists (
            select 1 from public.plan_items pi
            where pi.user_id = auth.uid() and pi.resource_id = r.id
          )
          or exists (
            select 1 from public.reflections rf
            where rf.user_id = auth.uid() and rf.resource_id = r.id
          )
          or exists (
            select 1
            from public.preworkshop_items pre
            join public.profiles p on p.id = auth.uid()
            where pre.batch_id = p.batch_id and pre.resource_id = r.id
          )
        )
    )
  );

drop policy if exists "resource_sections_insert_admin" on public.resource_sections;
create policy "resource_sections_insert_admin"
  on public.resource_sections for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "resource_sections_update_admin" on public.resource_sections;
create policy "resource_sections_update_admin"
  on public.resource_sections for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "resource_sections_delete_admin" on public.resource_sections;
create policy "resource_sections_delete_admin"
  on public.resource_sections for delete
  to authenticated
  using (public.is_admin());

-- 6. RLS for resources (youths see non-archived in active sections, OR already-referenced items)
drop policy if exists "resources_select_authenticated" on public.resources;
drop policy if exists "resources_select" on public.resources;
create policy "resources_select"
  on public.resources for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_archived = false
      and exists (
        select 1 from public.resource_sections s
        where s.id = resources.section_id and s.is_active = true
      )
    )
    or exists (
      select 1 from public.plan_items pi
      where pi.user_id = auth.uid() and pi.resource_id = resources.id
    )
    or exists (
      select 1 from public.reflections rf
      where rf.user_id = auth.uid() and rf.resource_id = resources.id
    )
    or exists (
      select 1
      from public.preworkshop_items pre
      join public.profiles p on p.id = auth.uid()
      where pre.batch_id = p.batch_id and pre.resource_id = resources.id
    )
  );

drop policy if exists "resources_insert_admin" on public.resources;
create policy "resources_insert_admin"
  on public.resources for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "resources_update_admin" on public.resources;
create policy "resources_update_admin"
  on public.resources for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "resources_delete_admin" on public.resources;
create policy "resources_delete_admin"
  on public.resources for delete
  to authenticated
  using (public.is_admin());

-- 7. Drop & recreate admin RPCs without depending on legacy resources.type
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
      count(r.id) as completions,
      coalesce(sum(r.points), 0)::bigint as points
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
    coalesce(rb.points, 0)::bigint as total_points,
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
  points bigint,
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
      count(r.id) as completed_count,
      coalesce(sum(r.points), 0)::bigint as points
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
    coalesce(rs.points, 0)::bigint as points,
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
  order by coalesce(rs.points, 0) desc, coalesce(p.full_name, p.email) asc;
end;
$$;

revoke all on function public.admin_get_youth_progress(uuid) from public;
grant execute on function public.admin_get_youth_progress(uuid) to authenticated;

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
    s.name_en as section_name,
    res.content_type as content_type,
    r.question_snapshot as question,
    r.content,
    r.completed_at
  from public.reflections r
  join public.resources res on res.id = r.resource_id
  join public.resource_sections s on s.id = res.section_id
  join public.profiles p on p.id = r.user_id
  where r.user_id = p_user_id
    and p.role = 'youth'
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
    'My activity'::text as section_name,
    'action'::text as content_type,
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
