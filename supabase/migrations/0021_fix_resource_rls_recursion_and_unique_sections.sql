-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0021:
-- 1. Fix RLS infinite recursion (42P17) between resource_sections
--    and resources using SECURITY DEFINER helpers (without weakening RLS).
-- 2. Block duplicate section names ignoring case and extra spaces.
-- ============================================================

-- 1. SECURITY DEFINER helpers to break the mutual RLS cycle
create or replace function public.is_section_active(p_section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.resource_sections s
    where s.id = p_section_id
      and s.is_active = true
  );
$$;

revoke all on function public.is_section_active(uuid) from public;
grant execute on function public.is_section_active(uuid) to authenticated;

create or replace function public.user_references_section(p_section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.resources r
    where r.section_id = p_section_id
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
  );
$$;

revoke all on function public.user_references_section(uuid) from public;
grant execute on function public.user_references_section(uuid) to authenticated;

-- 2. Replace recursive SELECT policies with non-recursive ones (same least-privilege rules)
drop policy if exists "resource_sections_select" on public.resource_sections;
create policy "resource_sections_select"
  on public.resource_sections for select
  to authenticated
  using (
    is_active = true
    or public.is_admin()
    or public.user_references_section(id)
  );

drop policy if exists "resources_select" on public.resources;
create policy "resources_select"
  on public.resources for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_archived = false
      and public.is_section_active(section_id)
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

-- 3. Enforce unique section names (case- and extra-space-insensitive)
create unique index if not exists idx_resource_sections_unique_name_en
  on public.resource_sections (lower(regexp_replace(trim(name_en), '\s+', ' ', 'g')));
