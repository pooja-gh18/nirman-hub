-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0004: Private Batch Photos Storage bucket,
-- batch_photos table, and Row Level Security policies.
-- ============================================================

-- 1. Metadata table for batch photo memories
create table if not exists public.batch_photos (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  uploader_name text not null default 'Nirman Youth',
  storage_path text not null unique,
  caption text,
  file_size integer not null check (file_size > 0 and file_size <= 2097152),
  created_at timestamptz not null default now()
);

create index if not exists idx_batch_photos_batch_created
  on public.batch_photos(batch_id, created_at desc);

alter table public.batch_photos enable row level security;

-- Read: admins can view any batch; youths can view only their own batch on/after workshop1_date
drop policy if exists "batch_photos_select" on public.batch_photos;
create policy "batch_photos_select"
  on public.batch_photos for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.profiles p
      join public.batches b on b.id = p.batch_id
      where p.id = auth.uid()
        and p.batch_id = batch_photos.batch_id
        and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
    )
  );

-- Insert: youths of the batch or admin, on/after the batch's workshop1_date
drop policy if exists "batch_photos_insert" on public.batch_photos;
create policy "batch_photos_insert"
  on public.batch_photos for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.batches b
      where b.id = batch_photos.batch_id
        and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
        and (
          public.is_admin()
          or exists (
            select 1
            from public.profiles p
            where p.id = auth.uid()
              and p.batch_id = batch_photos.batch_id
          )
        )
    )
  );

-- Delete: youths can delete their own uploads; admins can delete any
drop policy if exists "batch_photos_delete" on public.batch_photos;
create policy "batch_photos_delete"
  on public.batch_photos for delete
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
  );

-- 2. Private Supabase Storage bucket: batch-photos (max 2 MB, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'batch-photos',
  'batch-photos',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Storage path convention: <batch_id>/<user_id>/<filename>
-- (storage.foldername(name))[1] = batch_id
-- (storage.foldername(name))[2] = user_id

drop policy if exists "batch_photos_storage_select" on storage.objects;
create policy "batch_photos_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'batch-photos'
    and (
      public.is_admin()
      or exists (
        select 1
        from public.profiles p
        join public.batches b on b.id = p.batch_id
        where p.id = auth.uid()
          and p.batch_id::text = (storage.foldername(name))[1]
          and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
      )
    )
  );

drop policy if exists "batch_photos_storage_insert" on storage.objects;
create policy "batch_photos_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'batch-photos'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1
      from public.batches b
      where b.id::text = (storage.foldername(name))[1]
        and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
        and (
          public.is_admin()
          or exists (
            select 1
            from public.profiles p
            where p.id = auth.uid()
              and p.batch_id = b.id
          )
        )
    )
  );

drop policy if exists "batch_photos_storage_delete" on storage.objects;
create policy "batch_photos_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'batch-photos'
    and (
      public.is_admin()
      or (storage.foldername(name))[2] = auth.uid()::text
    )
  );
