-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0010: Allow admins to read ONLY reflections created
-- after this change (letters and private chats stay hidden).
-- ============================================================

-- 1. Existing reflections stay hidden (`default false`);
--    all NEW reflections created after this migration default to `true`.
alter table public.reflections
  add column if not exists admin_visible boolean not null default false;

alter table public.reflections
  alter column admin_visible set default true;

-- 2. Prevent users from tampering with `admin_visible`
create or replace function public.protect_reflection_admin_visible()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.admin_visible := true;
    elsif tg_op = 'UPDATE' then
      new.admin_visible := old.admin_visible;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_reflection_admin_visible on public.reflections;
create trigger trg_protect_reflection_admin_visible
  before insert or update on public.reflections
  for each row execute function public.protect_reflection_admin_visible();

-- 3. Secure RPC for admins to read a youth's NEW reflections (read-only)
--    Letters and private chats remain completely inaccessible to admins.
create or replace function public.admin_get_youth_reflections(p_user_id uuid)
returns table (
  reflection_id uuid,
  resource_title text,
  resource_type text,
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
    res.title as resource_title,
    res.type as resource_type,
    r.content,
    r.completed_at
  from public.reflections r
  join public.resources res on res.id = r.resource_id
  join public.profiles p on p.id = r.user_id
  where r.user_id = p_user_id
    and p.role = 'youth'
    and r.admin_visible = true
  order by r.completed_at desc;
end;
$$;

revoke all on function public.admin_get_youth_reflections(uuid) from public;
grant execute on function public.admin_get_youth_reflections(uuid) to authenticated;
