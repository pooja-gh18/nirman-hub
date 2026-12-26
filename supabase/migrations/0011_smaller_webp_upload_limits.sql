-- Migration 0011: Smaller WebP upload limits
-- Batch photos: max 500 KB (512000 bytes), WebP
-- Profile media: max 400 KB (409600 bytes) at bucket level (banner 400 KB, avatar 200 KB enforced in app), WebP

update storage.buckets
set
  public = false,
  file_size_limit = 512000,
  allowed_mime_types = array['image/webp']
where id = 'batch-photos';

update storage.buckets
set
  public = false,
  file_size_limit = 409600,
  allowed_mime_types = array['image/webp']
where id = 'profile-media';

-- Tighten batch_photos.file_size check for all new inserts/updates without failing on older rows
alter table public.batch_photos
  drop constraint if exists batch_photos_file_size_check;

alter table public.batch_photos
  add constraint batch_photos_file_size_check
  check (file_size > 0 and file_size <= 512000) not valid;
