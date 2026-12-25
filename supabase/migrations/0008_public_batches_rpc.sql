-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0008: Expose ONLY batch id and name for /signup
-- visitors who are not signed in yet. No other RLS is changed.
-- ============================================================

create or replace function public.get_public_batches()
returns table (
  id uuid,
  name text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    b.id,
    b.name
  from public.batches b
  order by b.workshop1_date asc, b.name asc;
$$;

revoke all on function public.get_public_batches() from public;
grant execute on function public.get_public_batches() to anon, authenticated;
