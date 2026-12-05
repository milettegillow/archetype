-- Franchise aliases, so different spellings find the same cached cast.
alter table public.franchise_cache
  add column if not exists aliases text[] not null default '{}';

create index if not exists franchise_cache_aliases_idx
  on public.franchise_cache using gin (aliases);

-- The short version shown at the end of the deck.
alter table public.profiles
  add column if not exists short_version text,
  add column if not exists short_version_at timestamptz;
