-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0005: Fix storage.objects RLS (`b.name` shadowed
-- `storage.objects.name`), allow admin uploads to any batch,
-- and raise max compressed photo size from 2 MB to 5 MB.
-- ============================================================

-- 1. Raise batch_photos table file_size limit to 5 MB (5242880 bytes)
alter table public.batch_photos
  drop constraint if exists batch_photos_file_size_check;

alter table public.batch_photos
  add constraint batch_photos_file_size_check
  check (file_size > 0 and file_size <= 5242880);

-- 2. Raise private bucket limit to 5 MB (5242880 bytes)
update storage.buckets
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'batch-photos';

-- 3. Fix batch_photos table RLS policies
-- Admin can insert into ANY batch; youths only into their own batch on/after workshop1_date.
drop policy if exists "batch_photos_insert" on public.batch_photos;
create policy "batch_photos_insert"
  on public.batch_photos for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and (
      public.is_admin()
      or exists (
        select 1
        from public.profiles p
        join public.batches b on b.id = p.batch_id
        where p.id = auth.uid()
          and p.batch_id = batch_photos.batch_id
          and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
      )
    )
  );

-- 4. Fix storage.objects RLS policies
-- IMPORTANT: Always qualify `storage.objects.name` because `public.batches`
-- also has a `name` column that previously shadowed `name` inside subqueries!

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
          and p.batch_id::text = (storage.foldername(storage.objects.name))[1]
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
    and (storage.foldername(storage.objects.name))[2] = auth.uid()::text
    and (
      (
        public.is_admin()
        and exists (
          select 1
          from public.batches b
          where b.id::text = (storage.foldername(storage.objects.name))[1]
        )
      )
      or exists (
        select 1
        from public.profiles p
        join public.batches b on b.id = p.batch_id
        where p.id = auth.uid()
          and p.batch_id::text = (storage.foldername(storage.objects.name))[1]
          and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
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
      or (storage.foldername(storage.objects.name))[2] = auth.uid()::text
    )
  );
