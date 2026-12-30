-- Migration 0023: Unlock Letter to Self 6 months after Workshop .1 date (IST)
-- Previously, letters unlocked on batches.workshop2_date.
-- Now:
--   - Insert window: from workshop1_date (inclusive) until (workshop1_date + interval '6 months')::date (exclusive)
--   - Read (SELECT): on or after (workshop1_date + interval '6 months')::date (database time in Asia/Kolkata)
--   - No UPDATE or DELETE policies for authenticated users; admins still cannot read letters.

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
        and (now() at time zone 'Asia/Kolkata')::date < (b.workshop1_date + interval '6 months')::date
    )
  );

drop policy if exists "letters_select_after_workshop2" on public.letters;
drop policy if exists "letters_select_after_6_months" on public.letters;
create policy "letters_select_after_6_months"
  on public.letters for select
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.profiles p
      join public.batches b on b.id = p.batch_id
      where p.id = auth.uid()
        and (now() at time zone 'Asia/Kolkata')::date >= (b.workshop1_date + interval '6 months')::date
    )
  );
