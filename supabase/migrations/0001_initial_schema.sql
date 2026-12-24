-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0001: Core tables, triggers, and Row Level Security
-- ============================================================

-- Needed for gen_random_uuid()
create extension if not exists pgcrypto;

-- 1. Batches (readable by every signed-in user)
create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  workshop1_date date not null,
  workshop2_date date not null,
  created_at timestamptz not null default now(),
  constraint batches_dates_valid check (workshop2_date > workshop1_date)
);

-- 2. Profiles (one row per auth user; role cannot be changed by the user)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  phone text,
  batch_id uuid references public.batches(id) on delete set null,
  language text not null default 'en' check (language in ('en', 'hi', 'mr')),
  role text not null default 'youth' check (role in ('youth', 'admin')),
  setup_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Resources (books, movies, articles, videos imported from resources.csv)
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('book', 'movie', 'article', 'video')),
  title text not null,
  link text,
  created_at timestamptz not null default now(),
  constraint resources_type_title_unique unique (type, title)
);

-- 4. Pre-workshop items (linked per batch)
create table if not exists public.preworkshop_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  resource_id uuid not null references public.resources(id) on delete cascade,
  due_date date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint preworkshop_batch_resource_unique unique (batch_id, resource_id)
);

-- 5. Plan items (each user's personal 12-month plan)
create table if not exists public.plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resource_id uuid not null references public.resources(id) on delete cascade,
  planned_date date,
  month_number integer check (month_number between 1 and 12),
  created_at timestamptz not null default now(),
  constraint plan_items_user_resource_unique unique (user_id, resource_id)
);

-- 6. Reflections (completion requires a reflection; 10 points each)
create table if not exists public.reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resource_id uuid not null references public.resources(id) on delete cascade,
  plan_item_id uuid references public.plan_items(id) on delete set null,
  preworkshop_item_id uuid references public.preworkshop_items(id) on delete set null,
  content text not null check (char_length(trim(content)) > 0),
  points integer not null default 10 check (points = 10),
  completed_at timestamptz not null default now(),
  constraint reflections_user_resource_unique unique (user_id, resource_id)
);

-- 7. Letters to Self (one per user; locked until workshop2_date using DB time in IST)
create table if not exists public.letters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0),
  written_at timestamptz not null default now()
);

-- Helpful indexes
create index if not exists idx_profiles_batch_id on public.profiles(batch_id);
create index if not exists idx_preworkshop_batch_id on public.preworkshop_items(batch_id);
create index if not exists idx_plan_items_user_id on public.plan_items(user_id);
create index if not exists idx_plan_items_planned_date on public.plan_items(planned_date);
create index if not exists idx_reflections_user_id on public.reflections(user_id);

-- ============================================================
-- Helper functions & triggers
-- ============================================================

-- Prevent regular authenticated users from changing their own role
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user = 'authenticated' and new.role is distinct from old.role then
    raise exception 'Users are not allowed to change their role.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_role on public.profiles;
create trigger trg_protect_profile_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- Auto-create a profile row when a new Google user signs in
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    'youth'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Safe helper so the app can check IF a user already wrote a letter
-- without exposing its locked content before workshop2_date
create or replace function public.has_written_letter()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.letters where user_id = auth.uid()
  );
$$;

revoke all on function public.has_written_letter() from public;
grant execute on function public.has_written_letter() to authenticated;

-- ============================================================
-- Row Level Security (enabled on EVERY table)
-- ============================================================

alter table public.batches enable row level security;
alter table public.profiles enable row level security;
alter table public.resources enable row level security;
alter table public.preworkshop_items enable row level security;
alter table public.plan_items enable row level security;
alter table public.reflections enable row level security;
alter table public.letters enable row level security;

-- Shared reference tables: everyone signed in can read
drop policy if exists "batches_select_authenticated" on public.batches;
create policy "batches_select_authenticated"
  on public.batches for select
  to authenticated
  using (true);

drop policy if exists "resources_select_authenticated" on public.resources;
create policy "resources_select_authenticated"
  on public.resources for select
  to authenticated
  using (true);

drop policy if exists "preworkshop_select_authenticated" on public.preworkshop_items;
create policy "preworkshop_select_authenticated"
  on public.preworkshop_items for select
  to authenticated
  using (true);

-- Profiles: own row only; role must stay 'youth' on insert and unchanged on update
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid() and role = 'youth');

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- Plan items: users manage only their own rows
drop policy if exists "plan_items_select_own" on public.plan_items;
create policy "plan_items_select_own"
  on public.plan_items for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "plan_items_insert_own" on public.plan_items;
create policy "plan_items_insert_own"
  on public.plan_items for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "plan_items_update_own" on public.plan_items;
create policy "plan_items_update_own"
  on public.plan_items for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "plan_items_delete_own" on public.plan_items;
create policy "plan_items_delete_own"
  on public.plan_items for delete
  to authenticated
  using (user_id = auth.uid());

-- Reflections: users manage only their own rows
drop policy if exists "reflections_select_own" on public.reflections;
create policy "reflections_select_own"
  on public.reflections for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "reflections_insert_own" on public.reflections;
create policy "reflections_insert_own"
  on public.reflections for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "reflections_update_own" on public.reflections;
create policy "reflections_update_own"
  on public.reflections for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "reflections_delete_own" on public.reflections;
create policy "reflections_delete_own"
  on public.reflections for delete
  to authenticated
  using (user_id = auth.uid());

-- Letters: write ONCE between workshop1_date and workshop2_date;
-- READ ONLY on or after workshop2_date (enforced using DB time in Asia/Kolkata).
-- No UPDATE or DELETE policy for authenticated users.
drop policy if exists "letters_insert_during_window" on public.letters;
create policy "letters_insert_during_window"
  on public.letters for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.profiles p
      join public.batches b on b.id = p.batch_id
      where p.id = auth.uid()
        and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
        and (now() at time zone 'Asia/Kolkata')::date < b.workshop2_date
    )
  );

drop policy if exists "letters_select_after_workshop2" on public.letters;
create policy "letters_select_after_workshop2"
  on public.letters for select
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.profiles p
      join public.batches b on b.id = p.batch_id
      where p.id = auth.uid()
        and (now() at time zone 'Asia/Kolkata')::date >= b.workshop2_date
    )
  );
