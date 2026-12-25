-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0009: Security hardening (Part 1)
-- 1. Lock batch_id and setup_completed after setup (fix SECURITY DEFINER check).
-- 2. Fill community_message_reports snapshots inside the database.
-- 3. Restrict reflections INSERT to batch pre-workshop items or own plan items.
-- ============================================================

-- 1. Fix protect_profile_role() trigger:
-- Inside SECURITY DEFINER, `current_user` is the function owner (not 'authenticated'),
-- so check `auth.role() = 'authenticated'` and allow admins / SQL Editor freely.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Users are not allowed to change their role.';
    end if;
    if old.setup_completed = true and new.batch_id is distinct from old.batch_id then
      raise exception 'Users are not allowed to change their batch after setup.';
    end if;
    if old.setup_completed = true and new.setup_completed is distinct from true then
      raise exception 'Users are not allowed to reset setup_completed.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Tighten profiles_update_own RLS policy to reinforce role, batch_id, and setup_completed
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and (
      public.is_admin()
      or (
        role = (select p.role from public.profiles p where p.id = auth.uid())
        and (
          (select p.setup_completed from public.profiles p where p.id = auth.uid()) = false
          or (
            setup_completed = true
            and batch_id is not distinct from (
              select p.batch_id from public.profiles p where p.id = auth.uid()
            )
          )
        )
      )
    )
  );

-- 2. Fill report snapshot fields inside the database so clients cannot forge reports
create or replace function public.fill_report_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group_name text;
  v_content text;
  v_sender_name text;
begin
  if new.message_id is null then
    raise exception 'A valid message_id is required to submit a report.';
  end if;

  select
    g.name,
    m.content,
    coalesce(nullif(trim(s.full_name), ''), 'Nirman Youth')
  into
    v_group_name,
    v_content,
    v_sender_name
  from public.community_messages m
  join public.community_groups g on g.id = m.group_id
  left join public.profiles s on s.id = m.sender_id
  where m.id = new.message_id;

  if not found then
    raise exception 'Reported message not found.';
  end if;

  new.group_name_snapshot := v_group_name;
  new.message_content_snapshot := v_content;
  new.sender_name_snapshot := v_sender_name;
  return new;
end;
$$;

drop trigger if exists trg_fill_report_snapshot on public.community_message_reports;
create trigger trg_fill_report_snapshot
  before insert on public.community_message_reports
  for each row execute function public.fill_report_snapshot();

-- 3. Restrict reflections INSERT to the batch's pre-workshop items
--    or (on/after workshop1_date in IST) the youth's own plan_items.
drop policy if exists "reflections_insert_own" on public.reflections;
create policy "reflections_insert_own"
  on public.reflections for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and (
      exists (
        select 1
        from public.profiles p
        join public.preworkshop_items pi
          on pi.batch_id = p.batch_id
         and pi.resource_id = reflections.resource_id
        where p.id = auth.uid()
      )
      or exists (
        select 1
        from public.profiles p
        join public.batches b on b.id = p.batch_id
        join public.plan_items pl
          on pl.user_id = auth.uid()
         and pl.resource_id = reflections.resource_id
        where p.id = auth.uid()
          and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
      )
    )
  );
