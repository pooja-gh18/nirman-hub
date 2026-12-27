-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0019: Allow group members to edit ONLY the text of
-- their own community messages while still a group member.
-- - Never allow changing sender_id, group_id, or created_at.
-- - Automatically record edited_at inside the database.
-- - Reports already keep message_content_snapshot at report time
--   (via trg_fill_report_snapshot), so edits never alter past reports.
-- ============================================================

alter table public.community_messages
  add column if not exists edited_at timestamptz;

-- Protect immutable columns on UPDATE and stamp edited_at when content changes
create or replace function public.protect_community_message_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.group_id is distinct from old.group_id
     or new.sender_id is distinct from old.sender_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Only message content can be edited.';
  end if;

  if new.content is distinct from old.content then
    new.edited_at := now();
  else
    new.edited_at := old.edited_at;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_community_message_update on public.community_messages;
create trigger trg_protect_community_message_update
  before update on public.community_messages
  for each row execute function public.protect_community_message_update();

-- RLS: sender can UPDATE only their own message, only while still a group member
drop policy if exists "community_messages_update_own" on public.community_messages;
create policy "community_messages_update_own"
  on public.community_messages for update
  to authenticated
  using (
    sender_id = auth.uid()
    and public.is_group_member(group_id)
  )
  with check (
    sender_id = auth.uid()
    and public.is_group_member(group_id)
    and char_length(trim(content)) between 1 and 1000
  );
