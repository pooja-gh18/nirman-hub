-- Migration 0026: Add optional "My purpose" field to profiles (max 10 words, max 100 chars)
-- Visible only to approved youths of the same batch (via get_batchmates()) and admins.
-- Never exposes phone or email.

alter table public.profiles
  add column if not exists purpose text;

alter table public.profiles
  drop constraint if exists profiles_purpose_length_check;

alter table public.profiles
  add constraint profiles_purpose_length_check
  check (
    purpose is null
    or (
      char_length(trim(purpose)) <= 100
      and coalesce(array_length(regexp_split_to_array(nullif(trim(purpose), ''), '\s+'), 1), 0) <= 10
    )
  );

-- Drop and recreate get_batchmates() to include purpose (return signature changed).
-- Only approved youths of the same batch can call it; never returns phone or email.
drop function if exists public.get_batchmates();
create or replace function public.get_batchmates()
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  avatar_path text,
  purpose text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_approved() then
    return;
  end if;

  return query
  select
    p.id as user_id,
    coalesce(nullif(trim(p.full_name), ''), 'Nirman Youth') as full_name,
    p.avatar_url,
    p.avatar_path,
    nullif(trim(p.purpose), '') as purpose
  from public.profiles me
  join public.profiles p on p.batch_id = me.batch_id
  where me.id = auth.uid()
    and me.role = 'youth'
    and me.approval_status = 'approved'
    and me.batch_id is not null
    and p.role = 'youth'
    and p.approval_status = 'approved'
  order by coalesce(p.full_name, '') asc;
end;
$$;

revoke all on function public.get_batchmates() from public;
grant execute on function public.get_batchmates() to authenticated;
