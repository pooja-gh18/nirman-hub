-- ============================================================
-- NIRMAN - Youth for Purposeful Life
-- Migration 0017: Optional dates on plan items & custom activities,
-- required month_number (backfilled) on both tables,
-- Month 1-12 RLS allowing NULL planned_date while clamping non-null
-- dates to that month (and >= workshop1_date in Month 1),
-- and updated save_month_plan_batch RPC (never defaults to today).
-- ============================================================

-- 1. Helper: validates that p_date is NULL OR inside the user's batch Month N (1..12).
--    For Month 1, non-null dates before workshop1_date are rejected.
create or replace function public.is_date_in_batch_month(
  p_user_id uuid,
  p_month_number int,
  p_date date
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_w1 date;
  v_month_start date;
  v_month_end date;
  v_effective_start date;
begin
  if p_month_number is null or p_month_number < 1 or p_month_number > 12 then
    return false;
  end if;

  select b.workshop1_date
    into v_w1
  from public.profiles p
  join public.batches b on b.id = p.batch_id
  where p.id = p_user_id;

  if v_w1 is null then
    return false;
  end if;

  -- Optional date: NULL is always valid as long as the user has a batch and month is 1..12
  if p_date is null then
    return true;
  end if;

  v_month_start := (date_trunc('month', v_w1) + make_interval(months => p_month_number - 1))::date;
  v_month_end := (v_month_start + interval '1 month' - interval '1 day')::date;
  v_effective_start := case when p_month_number = 1 then greatest(v_month_start, v_w1) else v_month_start end;

  return p_date >= v_effective_start and p_date <= v_month_end;
end;
$$;

revoke all on function public.is_date_in_batch_month(uuid, int, date) from public;
grant execute on function public.is_date_in_batch_month(uuid, int, date) to authenticated;

-- 2. Ensure plan_items.planned_date is nullable and month_number exists, is backfilled, and required
alter table public.plan_items
  alter column planned_date drop not null;

alter table public.plan_items
  add column if not exists month_number int;

update public.plan_items pi
set month_number = case
  when pi.planned_date is null or b.workshop1_date is null then 1
  else greatest(
    1,
    least(
      12,
      ((extract(year from pi.planned_date)::int - extract(year from b.workshop1_date)::int) * 12)
      + (extract(month from pi.planned_date)::int - extract(month from b.workshop1_date)::int)
      + 1
    )
  )
end
from public.profiles p
left join public.batches b on b.id = p.batch_id
where pi.user_id = p.id
  and (pi.month_number is null or pi.month_number < 1 or pi.month_number > 12);

-- Fallback in case any row had no matching profile join above
update public.plan_items
set month_number = 1
where month_number is null or month_number < 1 or month_number > 12;

alter table public.plan_items
  alter column month_number set not null;

alter table public.plan_items
  drop constraint if exists plan_items_month_number_check;

alter table public.plan_items
  add constraint plan_items_month_number_check
  check (month_number between 1 and 12);

-- 3. Make custom_plan_activities.planned_date nullable
alter table public.custom_plan_activities
  alter column planned_date drop not null;

-- 4. RLS for plan_items: allow NULL planned_date; validate non-null dates inside month_number
drop policy if exists "plan_items_insert_own" on public.plan_items;
create policy "plan_items_insert_own"
  on public.plan_items for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.profiles p
      join public.batches b on b.id = p.batch_id
      where p.id = auth.uid()
        and (now() at time zone 'Asia/Kolkata')::date >= b.workshop1_date
    )
    and public.is_date_in_batch_month(auth.uid(), month_number, planned_date)
  );

drop policy if exists "plan_items_update_own" on public.plan_items;
create policy "plan_items_update_own"
  on public.plan_items for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and public.is_date_in_batch_month(auth.uid(), month_number, planned_date)
  );

drop policy if exists "plan_items_delete_own" on public.plan_items;
create policy "plan_items_delete_own"
  on public.plan_items for delete
  to authenticated
  using (user_id = auth.uid());

-- 5. Update atomic RPC save_month_plan_batch:
--    Dates are optional (saved as NULL when omitted; never defaulted to today).
create or replace function public.save_month_plan_batch(
  p_month_number int,
  p_resource_picks jsonb default '[]'::jsonb,
  p_custom_activities jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_w1 date;
  v_item jsonb;
  v_resource_id uuid;
  v_date_text text;
  v_date date;
  v_title text;
  v_details text;
  v_client_key text;
  v_saved_resources int := 0;
  v_saved_custom int := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if public.is_admin() then
    raise exception 'Only youths can save to a 12-month plan';
  end if;

  if p_month_number is null or p_month_number < 1 or p_month_number > 12 then
    raise exception 'Invalid month number';
  end if;

  select b.workshop1_date
    into v_w1
  from public.profiles p
  join public.batches b on b.id = p.batch_id
  where p.id = v_uid;

  if v_w1 is null or (now() at time zone 'Asia/Kolkata')::date < v_w1 then
    raise exception '12-month planning unlocks on your batch Workshop .1 date';
  end if;

  -- Save picked resources (planned_date optional; NULL when omitted)
  for v_item in select * from jsonb_array_elements(coalesce(p_resource_picks, '[]'::jsonb))
  loop
    v_resource_id := (v_item->>'resourceId')::uuid;
    v_date_text := nullif(trim(coalesce(v_item->>'plannedDate', '')), '');
    v_date := case when v_date_text is null then null else v_date_text::date end;

    if not public.is_date_in_batch_month(v_uid, p_month_number, v_date) then
      raise exception 'DATE_OUT_OF_MONTH: Date % is outside Month %', v_date, p_month_number;
    end if;

    insert into public.plan_items (user_id, resource_id, planned_date, month_number)
    values (v_uid, v_resource_id, v_date, p_month_number)
    on conflict (user_id, resource_id) do update
      set planned_date = excluded.planned_date,
          month_number = excluded.month_number;

    v_saved_resources := v_saved_resources + 1;
  end loop;

  -- Save custom activities (planned_date optional; NULL when omitted)
  for v_item in select * from jsonb_array_elements(coalesce(p_custom_activities, '[]'::jsonb))
  loop
    v_title := trim(coalesce(v_item->>'title', ''));
    v_details := nullif(trim(coalesce(v_item->>'details', '')), '');
    v_date_text := nullif(trim(coalesce(v_item->>'plannedDate', '')), '');
    v_date := case when v_date_text is null then null else v_date_text::date end;
    v_client_key := nullif(trim(coalesce(v_item->>'clientKey', '')), '');

    if char_length(v_title) < 1 or char_length(v_title) > 160 then
      raise exception 'INVALID_TITLE: Each activity needs a title (1-160 characters)';
    end if;

    if not public.is_date_in_batch_month(v_uid, p_month_number, v_date) then
      raise exception 'DATE_OUT_OF_MONTH: Date % is outside Month %', v_date, p_month_number;
    end if;

    if v_client_key is not null then
      insert into public.custom_plan_activities (
        user_id, month_number, title, details, planned_date, client_key
      )
      values (v_uid, p_month_number, v_title, v_details, v_date, v_client_key)
      on conflict (user_id, client_key) where client_key is not null do nothing;
    else
      insert into public.custom_plan_activities (
        user_id, month_number, title, details, planned_date
      )
      values (v_uid, p_month_number, v_title, v_details, v_date);
    end if;

    v_saved_custom := v_saved_custom + 1;
  end loop;

  return jsonb_build_object(
    'saved_resources', v_saved_resources,
    'saved_custom', v_saved_custom
  );
end;
$$;

revoke all on function public.save_month_plan_batch(int, jsonb, jsonb) from public;
grant execute on function public.save_month_plan_batch(int, jsonb, jsonb) to authenticated;
