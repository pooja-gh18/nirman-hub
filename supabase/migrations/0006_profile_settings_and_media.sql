-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0006: Profile avatar/banner storage (`profile-media`),
-- batch immutability after setup, and user-only storage RLS.
-- ============================================================

-- 1. Store custom Storage paths for avatar and banner on profiles
alter table public.profiles
  add column if not exists avatar_path text,
  add column if not exists banner_path text;

-- 2. Lock BOTH `role` (always) and `batch_id` (once setup_completed = true)
-- for regular authenticated users.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user = 'authenticated' then
    if new.role is distinct from old.role then
      raise exception 'Users are not allowed to change their role.';
    end if;
    if old.setup_completed = true and new.batch_id is distinct from old.batch_id then
      raise exception 'Users are not allowed to change their batch after setup.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 3. Private Storage bucket: profile-media (max 5 MB, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-media',
  'profile-media',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Path convention: <user_id>/<filename>
-- Users can ONLY read, upload, or delete inside their own folder.

drop policy if exists "profile_media_select_own" on storage.objects;
create policy "profile_media_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(storage.objects.name))[1] = auth.uid()::text
  );

drop policy if exists "profile_media_insert_own" on storage.objects;
create policy "profile_media_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'profile-media'
    and (storage.foldername(storage.objects.name))[1] = auth.uid()::text
  );

drop policy if exists "profile_media_delete_own" on storage.objects;
create policy "profile_media_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(storage.objects.name))[1] = auth.uid()::text
  );
