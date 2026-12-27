-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0018: Unique username (first_name + last_name, ignoring case
-- and extra spaces) and unique 10-digit phone number, plus a boolean-only
-- availability RPC for /signup before redirecting to Google OAuth.
-- ============================================================

-- 1. Immutable normalization helpers
create or replace function public.normalize_username(p_text text)
returns text
language sql
immutable
as $$
  select lower(regexp_replace(trim(coalesce(p_text, '')), '\s+', ' ', 'g'));
$$;

create or replace function public.normalize_phone_digits(p_phone text)
returns text
language sql
immutable
as $$
  select right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
$$;

-- 2. Add first_name and last_name columns on profiles (nullable for existing rows & admins)
alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text;

-- Backfill first_name / last_name from existing full_name where empty
update public.profiles
set
  first_name = split_part(regexp_replace(trim(full_name), '\s+', ' ', 'g'), ' ', 1),
  last_name = nullif(
    trim(
      substring(
        regexp_replace(trim(full_name), '\s+', ' ', 'g')
        from position(' ' in regexp_replace(trim(full_name), '\s+', ' ', 'g')) + 1
      )
    ),
    ''
  )
where (first_name is null or trim(first_name) = '')
  and full_name is not null
  and trim(full_name) <> ''
  and position(' ' in regexp_replace(trim(full_name), '\s+', ' ', 'g')) > 0;

-- 3. Trigger to keep first_name, last_name, and full_name in sync when edited
create or replace function public.sync_profile_name_parts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text;
  v_last text;
begin
  v_first := regexp_replace(trim(coalesce(new.first_name, '')), '\s+', ' ', 'g');
  v_last := regexp_replace(trim(coalesce(new.last_name, '')), '\s+', ' ', 'g');

  if v_first <> '' and v_last <> '' then
    new.first_name := v_first;
    new.last_name := v_last;
    new.full_name := v_first || ' ' || v_last;
  elsif new.full_name is not null then
    new.full_name := regexp_replace(trim(new.full_name), '\s+', ' ', 'g');
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_profile_name_parts on public.profiles;
create trigger trg_sync_profile_name_parts
  before insert or update on public.profiles
  for each row execute function public.sync_profile_name_parts();

-- 4. Enforce unique username (case- and extra-space-insensitive) and unique 10-digit phone
--    Scoped to completed youth profiles so admins and incomplete auth rows never collide.
--    (NOTE: if this fails on existing test duplicates, rename/update those duplicate rows first.)
create unique index if not exists idx_profiles_unique_username_youth
  on public.profiles (public.normalize_username(full_name))
  where setup_completed = true
    and role = 'youth'
    and full_name is not null
    and trim(full_name) <> '';

create unique index if not exists idx_profiles_unique_phone_youth
  on public.profiles (public.normalize_phone_digits(phone))
  where setup_completed = true
    and role = 'youth'
    and phone is not null
    and char_length(public.normalize_phone_digits(phone)) = 10;

-- 5. Pre-OAuth availability check RPC: returns ONLY booleans (never exposes user data).
create or replace function public.check_signup_availability(
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_exclude_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_norm_name text;
  v_norm_phone text;
  v_username_taken boolean := false;
  v_phone_taken boolean := false;
begin
  v_norm_name := public.normalize_username(coalesce(p_first_name, '') || ' ' || coalesce(p_last_name, ''));
  v_norm_phone := public.normalize_phone_digits(p_phone);

  if v_norm_name <> '' then
    select exists (
      select 1
      from public.profiles p
      where p.setup_completed = true
        and p.role = 'youth'
        and (p_exclude_user_id is null or p.id <> p_exclude_user_id)
        and public.normalize_username(p.full_name) = v_norm_name
    ) into v_username_taken;
  end if;

  if char_length(v_norm_phone) = 10 then
    select exists (
      select 1
      from public.profiles p
      where p.setup_completed = true
        and p.role = 'youth'
        and (p_exclude_user_id is null or p.id <> p_exclude_user_id)
        and public.normalize_phone_digits(p.phone) = v_norm_phone
    ) into v_phone_taken;
  end if;

  return jsonb_build_object(
    'username_available', not v_username_taken,
    'phone_available', not v_phone_taken
  );
end;
$$;

revoke all on function public.check_signup_availability(text, text, text, uuid) from public;
grant execute on function public.check_signup_availability(text, text, text, uuid) to anon, authenticated;
