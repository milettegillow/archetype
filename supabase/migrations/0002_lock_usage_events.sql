-- usage_events caps API calls, so users must not be able to write or delete
-- their own rows. Only the service role (which bypasses RLS) writes them.
-- Users can still read their own rows.
drop policy if exists "usage_events_insert_own" on public.usage_events;
drop policy if exists "usage_events_update_own" on public.usage_events;
drop policy if exists "usage_events_delete_own" on public.usage_events;
