-- Archetype: initial schema

-- profiles ------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  completed_at timestamptz
);

-- system_results ------------------------------------------------------------
create table public.system_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  system text not null,
  value jsonb,
  source text check (source in ('test_upload', 'typed', 'chat', 'derived', 'verified', 'llm_import')),
  confidence text check (confidence in ('low', 'medium', 'high')),
  reasoning text,
  updated_at timestamptz not null default now(),
  unique (user_id, system)
);

-- uploads -------------------------------------------------------------------
create table public.uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text,
  test_type text,
  extracted jsonb,
  confirmed boolean not null default false,
  keep_file boolean not null default false,
  created_at timestamptz not null default now()
);

-- traits --------------------------------------------------------------------
create table public.traits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  traits jsonb,
  derived_at timestamptz not null default now()
);

-- chats ---------------------------------------------------------------------
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope text not null,
  messages jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, scope)
);

-- franchise_cache -----------------------------------------------------------
create table public.franchise_cache (
  franchise text primary key, -- canonical name
  display_name text,
  characters jsonb,
  generated_at timestamptz not null default now()
);

-- matches -------------------------------------------------------------------
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  franchise text not null,
  results jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, franchise)
);

-- usage_events (used to cap API calls per user) -----------------------------
create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);

create index usage_events_user_kind_created_idx
  on public.usage_events (user_id, kind, created_at desc);

-- Row-level security --------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.system_results  enable row level security;
alter table public.uploads         enable row level security;
alter table public.traits          enable row level security;
alter table public.chats           enable row level security;
alter table public.franchise_cache enable row level security;
alter table public.matches         enable row level security;
alter table public.usage_events    enable row level security;

-- Own-rows policies on every user table
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'system_results', 'uploads', 'traits',
    'chats', 'matches', 'usage_events'
  ]
  loop
    execute format(
      'create policy "%1$s_select_own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "%1$s_insert_own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "%1$s_update_own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "%1$s_delete_own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end
$$;

-- franchise_cache: any signed-in user can read. There are deliberately no
-- insert/update/delete policies, so only the service role (which bypasses
-- RLS) can write.
create policy "franchise_cache_read_authenticated"
  on public.franchise_cache for select to authenticated using (true);

-- Storage: private "uploads" bucket -----------------------------------------
insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', false)
on conflict (id) do nothing;

-- Each user is limited to files under a top-level folder named with their id,
-- e.g. uploads/<user_id>/result.pdf
create policy "uploads_select_own_folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "uploads_insert_own_folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "uploads_update_own_folder"
  on storage.objects for update to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "uploads_delete_own_folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
