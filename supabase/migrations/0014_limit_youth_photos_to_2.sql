-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0014: Limit each youth to a maximum of 2 photos
-- in Photo Memories (admin has no limit).
-- Enforced by RLS on batch_photos & storage.objects AND by a
-- serialized BEFORE INSERT trigger using pg_advisory_xact_lock
-- so concurrent uploads cannot bypass the limit.
-- Existing photos over 2 are kept; youths cannot upload again
-- until they have fewer than 2.
-- ============================================================

-- 1. Trigger with advisory transaction lock to prevent race conditions on concurrent inserts
create or replace function public.enforce_youth_photo_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count bigint;
begin
  -- Admins have no upload limit
  if public.is_admin() then
    return new;
  end if;

  -- Serialize concurrent inserts for the same user in this transaction
  perform pg_advisory_xact_lock(hashtext('batch_photos:' || new.user_id::text));

  select count(*)
    into v_count
  from public.batch_photos
  where user_id = new.user_id;

  if v_count >= 2 then
    raise exception 'PHOTO_LIMIT_REACHED: Each youth can upload up to 2 photos.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_youth_photo_limit on public.batch_photos;
create trigger trg_enforce_youth_photo_limit
  before insert on public.batch_photos
  for each row execute function public.enforce_youth_photo_limit();

-- 2. Update batch_photos INSERT RLS policy to enforce < 2 photos for non-admins
drop policy if exists "batch_photos_insert" on public.batch_photos;
create policy "batch_photos_insert"
  on public.batch_photos for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and (
      public.is_admin()
      or (
        exists (
          select 1
          from public.profiles p
          join public.batches b on b.id = p.batch_id
          where p.id = auth.uid()
            and p.batch_id = batch_photos.batch_id
            and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
        )
        and (
          select count(*)
          from public.batch_photos bp
          where bp.user_id = auth.uid()
        ) < 2
      )
    )
  );

-- 3. Update storage.objects INSERT RLS policy to enforce < 2 files for non-admins
--    (Qualify storage.objects.name so public.batches.name never shadows it.)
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
      or (
        exists (
          select 1
          from public.profiles p
          join public.batches b on b.id = p.batch_id
          where p.id = auth.uid()
            and p.batch_id::text = (storage.foldername(storage.objects.name))[1]
            and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
        )
        and (
          select count(*)
          from public.batch_photos bp
          where bp.user_id = auth.uid()
        ) < 2
        and (
          select count(*)
          from storage.objects so
          where so.bucket_id = 'batch-photos'
            and (storage.foldername(so.name))[2] = auth.uid()::text
        ) < 2
      )
    )
  );
