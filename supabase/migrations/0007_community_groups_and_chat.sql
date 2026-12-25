-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0007: Community groups, real-time chat, message
-- reporting, strict Row Level Security, and batchmate avatars.
-- ============================================================

-- 1. Tables
create table if not exists public.community_groups (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 60),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.community_group_members (
  group_id uuid not null references public.community_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.community_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.community_groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.community_message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references public.community_messages(id) on delete set null,
  group_name_snapshot text not null,
  message_content_snapshot text not null,
  sender_name_snapshot text not null,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null default 'Inappropriate message' check (char_length(trim(reason)) between 1 and 300),
  status text not null default 'open' check (status in ('open', 'removed', 'dismissed')),
  created_at timestamptz not null default now(),
  constraint community_reports_unique_per_user unique (message_id, reporter_id)
);

create index if not exists idx_comm_groups_batch on public.community_groups(batch_id);
create index if not exists idx_comm_members_user on public.community_group_members(user_id);
create index if not exists idx_comm_messages_group_created on public.community_messages(group_id, created_at asc);
create index if not exists idx_comm_reports_status on public.community_message_reports(status, created_at desc);

-- 2. Security helper functions (SECURITY DEFINER to avoid RLS recursion)
create or replace function public.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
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
  select exists (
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
      and other.role = 'youth'
      and me.batch_id is not null
      and me.batch_id = other.batch_id
  );
$$;

-- Returns ONLY name and avatar fields for same-batch youths (never email or phone!)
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
    and me.batch_id is not null
    and p.role = 'youth'
  order by coalesce(p.full_name, '') asc;
end;
$$;

-- Returns ONLY reported messages to admins (unreported chats are never accessible)
create or replace function public.admin_get_reported_messages()
returns table (
  report_id uuid,
  message_id uuid,
  group_name text,
  message_content text,
  sender_name text,
  reporter_name text,
  reason text,
  status text,
  reported_at timestamptz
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
    r.id as report_id,
    r.message_id,
    r.group_name_snapshot as group_name,
    r.message_content_snapshot as message_content,
    r.sender_name_snapshot as sender_name,
    coalesce(nullif(trim(rep.full_name), ''), 'Nirman Youth') as reporter_name,
    r.reason,
    r.status,
    r.created_at as reported_at
  from public.community_message_reports r
  left join public.profiles rep on rep.id = r.reporter_id
  where r.status = 'open'
  order by r.created_at desc;
end;
$$;

create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_action text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_message_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required.';
  end if;

  if p_action not in ('remove', 'dismiss') then
    raise exception 'Invalid moderation action.';
  end if;

  select message_id into v_message_id
  from public.community_message_reports
  where id = p_report_id;

  if not found then
    raise exception 'Report not found.';
  end if;

  if p_action = 'remove' then
    update public.community_message_reports
    set status = 'removed'
    where id = p_report_id
       or (v_message_id is not null and message_id = v_message_id);

    if v_message_id is not null then
      delete from public.community_messages where id = v_message_id;
    end if;
  else
    update public.community_message_reports
    set status = 'dismissed'
    where id = p_report_id;
  end if;
end;
$$;

revoke all on function public.is_group_member(uuid) from public;
revoke all on function public.is_group_creator(uuid) from public;
revoke all on function public.is_same_batch_youth(uuid) from public;
revoke all on function public.get_batchmates() from public;
revoke all on function public.admin_get_reported_messages() from public;
revoke all on function public.admin_resolve_report(uuid, text) from public;

grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_creator(uuid) to authenticated;
grant execute on function public.is_same_batch_youth(uuid) to authenticated;
grant execute on function public.get_batchmates() to authenticated;
grant execute on function public.admin_get_reported_messages() to authenticated;
grant execute on function public.admin_resolve_report(uuid, text) to authenticated;

-- 3. Enable Row Level Security on every Community table
alter table public.community_groups enable row level security;
alter table public.community_group_members enable row level security;
alter table public.community_messages enable row level security;
alter table public.community_message_reports enable row level security;

-- community_groups policies
drop policy if exists "comm_groups_select_member" on public.community_groups;
create policy "comm_groups_select_member"
  on public.community_groups for select
  to authenticated
  using (
    public.is_group_member(id)
    or created_by = auth.uid()
  );

drop policy if exists "comm_groups_insert_youth" on public.community_groups;
create policy "comm_groups_insert_youth"
  on public.community_groups for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'youth'
        and p.batch_id = community_groups.batch_id
    )
  );

drop policy if exists "comm_groups_delete_creator" on public.community_groups;
create policy "comm_groups_delete_creator"
  on public.community_groups for delete
  to authenticated
  using (created_by = auth.uid());

-- community_group_members policies
drop policy if exists "comm_members_select" on public.community_group_members;
create policy "comm_members_select"
  on public.community_group_members for select
  to authenticated
  using (
    public.is_group_member(group_id)
    or public.is_group_creator(group_id)
  );

drop policy if exists "comm_members_insert" on public.community_group_members;
create policy "comm_members_insert"
  on public.community_group_members for insert
  to authenticated
  with check (
    (
      public.is_group_creator(group_id)
      and (
        user_id = auth.uid()
        or public.is_same_batch_youth(user_id)
      )
    )
    or (
      public.is_group_member(group_id)
      and public.is_same_batch_youth(user_id)
    )
  );

drop policy if exists "comm_members_delete" on public.community_group_members;
create policy "comm_members_delete"
  on public.community_group_members for delete
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_group_creator(group_id)
  );

-- community_messages policies (STRICT: ONLY group members can read or send; NO admin SELECT!)
drop policy if exists "comm_messages_select_member" on public.community_messages;
create policy "comm_messages_select_member"
  on public.community_messages for select
  to authenticated
  using (public.is_group_member(group_id));

drop policy if exists "comm_messages_insert_member" on public.community_messages;
create policy "comm_messages_insert_member"
  on public.community_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_group_member(group_id)
  );

drop policy if exists "comm_messages_delete" on public.community_messages;
create policy "comm_messages_delete"
  on public.community_messages for delete
  to authenticated
  using (
    sender_id = auth.uid()
    or (
      public.is_admin()
      and exists (
        select 1
        from public.community_message_reports r
        where r.message_id = community_messages.id
          and r.status = 'open'
      )
    )
  );

-- community_message_reports policies
drop policy if exists "comm_reports_select" on public.community_message_reports;
create policy "comm_reports_select"
  on public.community_message_reports for select
  to authenticated
  using (
    reporter_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "comm_reports_insert" on public.community_message_reports;
create policy "comm_reports_insert"
  on public.community_message_reports for insert
  to authenticated
  with check (
    reporter_id = auth.uid()
    and message_id is not null
    and exists (
      select 1
      from public.community_messages m
      where m.id = community_message_reports.message_id
        and m.sender_id <> auth.uid()
        and public.is_group_member(m.group_id)
    )
  );

drop policy if exists "comm_reports_update_admin" on public.community_message_reports;
create policy "comm_reports_update_admin"
  on public.community_message_reports for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Allow same-batch youths to view ONLY avatar-* images in profile-media (never banner-*)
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
        and other.role = 'youth'
        and me.batch_id is not null
        and me.batch_id = other.batch_id
    )
  );

-- 5. Enable Supabase Realtime on community_messages (RLS still enforced per subscriber!)
do $$
begin
  alter publication supabase_realtime add table public.community_messages;
exception
  when duplicate_object then null;
end;
$$;
