-- BaconHouse — Migration 0004: Private Realtime channel for chat broadcast, presence & call signaling
-- Run once in Supabase Dashboard -> SQL Editor BEFORE releasing v0.2.1 (idempotent / safe to re-run).
--
-- v0.2.0 and older used a public channel, which anyone holding the publishable key could join.
-- v0.2.1 joins the same topic with `private: true`, and Realtime then checks the policies below.
-- Older clients keep working (public and private topics are separate), so this is safe to run early.

create or replace function public.can_access_household_topic(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.members m
    join public.households h on h.id = m.household_id
    where m.auth_user_id = (select auth.uid())
      and p_topic = 'baconhouse:rtc:' || upper(h.code)
  );
$$;

revoke all on function public.can_access_household_topic(text) from public, anon;
grant execute on function public.can_access_household_topic(text) to authenticated;

-- Listen: broadcast messages + presence
drop policy if exists "household_realtime_receive" on realtime.messages;
create policy "household_realtime_receive"
  on realtime.messages for select
  to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.can_access_household_topic((select realtime.topic()))
  );

-- Send: broadcast messages + presence tracking
drop policy if exists "household_realtime_send" on realtime.messages;
create policy "household_realtime_send"
  on realtime.messages for insert
  to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.can_access_household_topic((select realtime.topic()))
  );
