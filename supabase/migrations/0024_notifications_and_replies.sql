-- Migration 0024: Notifications & Admin Reflection Replies
-- Adds:
--   1. public.notifications (per-youth inbox; youths read own & can only mark read_at; only admin creates via RPCs)
--   2. public.reflection_replies (separate table so older private reflections stay untouched & hidden)
--   3. public.announcements (tracks idempotency via client_request_id to prevent double-sending)
--   4. SECURITY DEFINER RPCs (all enforce public.is_admin() inside):
--        - admin_send_announcement(p_batch_id, p_title, p_body, p_client_request_id) -> int recipient count
--        - admin_notify_new_resource(p_resource_id) -> reads title from DB, skips hidden sections, groups within 10 min
--        - admin_reply_to_reflection(p_reflection_kind, p_reflection_id, p_reply_text) -> checks visibility, notifies youth
--        - admin_get_youth_reflections(p_user_id) -> recreated with replies jsonb
-- All youth notifications target ONLY role = 'youth' AND setup_completed = true.

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  client_request_id uuid unique,
  batch_id uuid references public.batches(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  recipient_count int not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.announcements enable row level security;

drop policy if exists "announcements_admin_select" on public.announcements;
create policy "announcements_admin_select"
  on public.announcements for select
  to authenticated
  using (public.is_admin());

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('resource_added', 'announcement', 'reflection_reply')),
  title text not null,
  body text,
  resource_count int not null default 1,
  resource_ids uuid[],
  reflection_kind text check (reflection_kind is null or reflection_kind in ('activity', 'meeting', 'custom')),
  reflection_id uuid,
  reply_id uuid,
  batch_id uuid references public.batches(id) on delete set null,
  announcement_id uuid references public.announcements(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_created
  on public.notifications(user_id, created_at desc);

create index if not exists idx_notifications_user_unread
  on public.notifications(user_id)
  where read_at is null;

create index if not exists idx_notifications_resource_group
  on public.notifications(user_id, created_at desc)
  where type = 'resource_added' and read_at is null;

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "notifications_insert_admin" on public.notifications;
create policy "notifications_insert_admin"
  on public.notifications for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "notifications_update_read_own" on public.notifications;
create policy "notifications_update_read_own"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "notifications_delete_admin" on public.notifications;
create policy "notifications_delete_admin"
  on public.notifications for delete
  to authenticated
  using (public.is_admin());

-- Ensure youths can ONLY change read_at on their own notification rows
create or replace function public.protect_notification_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user = 'authenticated' and not public.is_admin() then
    if new.user_id is distinct from old.user_id
       or new.type is distinct from old.type
       or new.title is distinct from old.title
       or new.body is distinct from old.body
       or new.resource_count is distinct from old.resource_count
       or new.resource_ids is distinct from old.resource_ids
       or new.reflection_kind is distinct from old.reflection_kind
       or new.reflection_id is distinct from old.reflection_id
       or new.reply_id is distinct from old.reply_id
       or new.batch_id is distinct from old.batch_id
       or new.announcement_id is distinct from old.announcement_id
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at
    then
      raise exception 'Only read_at can be updated on notifications.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_notification_fields on public.notifications;
create trigger trg_protect_notification_fields
  before update on public.notifications
  for each row execute function public.protect_notification_fields();

-- Separate table for admin replies to visible reflections
create table if not exists public.reflection_replies (
  id uuid primary key default gen_random_uuid(),
  reflection_kind text not null check (reflection_kind in ('activity', 'meeting', 'custom')),
  reflection_id uuid not null,
  youth_id uuid not null references public.profiles(id) on delete cascade,
  admin_id uuid not null references public.profiles(id) on delete cascade,
  reply_text text not null check (char_length(trim(reply_text)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reflection_replies_lookup
  on public.reflection_replies(youth_id, reflection_kind, reflection_id);

create index if not exists idx_reflection_replies_ref
  on public.reflection_replies(reflection_kind, reflection_id, created_at asc);

alter table public.reflection_replies enable row level security;

drop policy if exists "reflection_replies_select_own_or_admin" on public.reflection_replies;
create policy "reflection_replies_select_own_or_admin"
  on public.reflection_replies for select
  to authenticated
  using (auth.uid() = youth_id or public.is_admin());

drop policy if exists "reflection_replies_insert_admin" on public.reflection_replies;
create policy "reflection_replies_insert_admin"
  on public.reflection_replies for insert
  to authenticated
  with check (public.is_admin() and admin_id = auth.uid());

drop policy if exists "reflection_replies_update_admin" on public.reflection_replies;
create policy "reflection_replies_update_admin"
  on public.reflection_replies for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "reflection_replies_delete_admin" on public.reflection_replies;
create policy "reflection_replies_delete_admin"
  on public.reflection_replies for delete
  to authenticated
  using (public.is_admin());

-- ============================================================
-- 1. Send announcement (one batch or all batches; completed youths only; idempotent)
-- ============================================================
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

  -- Prevent double-sending on repeated taps / retries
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
    client_request_id,
    batch_id,
    title,
    body,
    created_by
  )
  values (
    p_client_request_id,
    p_batch_id,
    v_title,
    v_body,
    auth.uid()
  )
  on conflict (client_request_id) do nothing
  returning id into v_ann_id;

  -- Race condition guard if two identical requests hit simultaneously
  if v_ann_id is null and p_client_request_id is not null then
    select a.id, a.recipient_count
      into v_ann_id, v_count
    from public.announcements a
    where a.client_request_id = p_client_request_id;

    return query select v_ann_id, coalesce(v_count, 0), true;
    return;
  end if;

  insert into public.notifications (
    user_id,
    type,
    title,
    body,
    batch_id,
    announcement_id,
    created_by
  )
  select
    p.id,
    'announcement',
    v_title,
    v_body,
    p_batch_id,
    v_ann_id,
    auth.uid()
  from public.profiles p
  where p.role = 'youth'
    and p.setup_completed = true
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

-- ============================================================
-- 2. Notify youths when admin adds a resource (reads title from DB, skips hidden sections, groups within 10 min)
-- ============================================================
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
        user_id,
        type,
        title,
        body,
        resource_count,
        resource_ids,
        created_by
      )
      values (
        v_youth.id,
        'resource_added',
        v_title,
        null,
        1,
        array[p_resource_id],
        auth.uid()
      );
      v_affected := v_affected + 1;
    end if;
  end loop;

  return v_affected;
end;
$$;

revoke all on function public.admin_notify_new_resource(uuid) from public;
grant execute on function public.admin_notify_new_resource(uuid) to authenticated;

-- ============================================================
-- 3. Admin reply to a visible reflection + notify youth
-- ============================================================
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
      and r.admin_visible = true;
  elsif p_reflection_kind = 'meeting' then
    select mr.user_id, ('Month ' || m.month_number || ' Meeting')
      into v_youth_id, v_title
    from public.meeting_reflections mr
    join public.monthly_meetings m on m.id = mr.meeting_id
    join public.profiles p on p.id = mr.user_id
    where mr.id = p_reflection_id
      and p.role = 'youth';
  elsif p_reflection_kind = 'custom' then
    select c.user_id, c.title
      into v_youth_id, v_title
    from public.custom_plan_activities c
    join public.profiles p on p.id = c.user_id
    where c.id = p_reflection_id
      and p.role = 'youth'
      and c.completed_at is not null;
  end if;

  if v_youth_id is null then
    raise exception 'Reflection not found or not visible to admin.';
  end if;

  insert into public.reflection_replies (
    reflection_kind,
    reflection_id,
    youth_id,
    admin_id,
    reply_text
  )
  values (
    p_reflection_kind,
    p_reflection_id,
    v_youth_id,
    auth.uid(),
    v_reply
  )
  returning id, public.reflection_replies.created_at
    into v_reply_id, v_created_at;

  -- Only notify youths who have completed sign-up
  if exists (
    select 1 from public.profiles
    where id = v_youth_id and role = 'youth' and setup_completed = true
  ) then
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      reflection_kind,
      reflection_id,
      reply_id,
      created_by
    )
    values (
      v_youth_id,
      'reflection_reply',
      coalesce(v_title, 'Reflection'),
      v_reply,
      p_reflection_kind,
      p_reflection_id,
      v_reply_id,
      auth.uid()
    );
  end if;

  return query select v_reply_id, v_reply, v_created_at;
end;
$$;

revoke all on function public.admin_reply_to_reflection(text, uuid, text) from public;
grant execute on function public.admin_reply_to_reflection(text, uuid, text) to authenticated;

-- ============================================================
-- 4. Update admin_get_youth_reflections(uuid) to include replies jsonb
-- ============================================================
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
    and c.completed_at is not null

  order by completed_at desc;
end;
$$;

revoke all on function public.admin_get_youth_reflections(uuid) from public;
grant execute on function public.admin_get_youth_reflections(uuid) to authenticated;
