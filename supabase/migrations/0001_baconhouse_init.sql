-- BaconHouse — Private 4-Person Family Hub Schema
-- Run this script once in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

-- 1. Households (private family space)
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null default 'BaconHouse',
  created_at timestamptz not null default now()
);

-- 2. Family Members (strictly capped at 4 members per household, 1 Supabase Auth account each)
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  auth_user_id uuid unique,
  username text unique,
  display_name text not null,
  role_label text not null default 'Keluarga',
  avatar_color text not null default '#14453D',
  avatar_initial text not null default 'B',
  avatar_url text,
  points integer not null default 0 check (points >= 0),
  created_at timestamptz not null default now()
);

create or replace function public.enforce_max_4_members()
returns trigger
language plpgsql
as $$
declare
  member_count integer;
begin
  select count(*) into member_count
  from public.members
  where household_id = new.household_id;

  if member_count >= 4 then
    raise exception 'BaconHouse is private for at most 4 family members per household.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_max_4_members on public.members;
create trigger trg_enforce_max_4_members
before insert on public.members
for each row execute function public.enforce_max_4_members();

-- 3. Recipes (zero locking, zero checkboxes)
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  author_member_id uuid references public.members(id) on delete set null,
  author_name text not null,
  title text not null,
  cook_minutes integer not null default 20,
  base_servings integer not null default 1 check (base_servings between 1 and 12),
  photo_url text,
  is_tonight_pick boolean not null default false,
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recipe_notes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  author_name text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- 4. Family Notes (tagless, rich-format blocks)
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  author_member_id uuid references public.members(id) on delete set null,
  author_name text not null,
  title text not null,
  blocks jsonb not null default '[]'::jsonb,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Family Chat Messages (persisted fallback alongside WebRTC DataChannel)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  sender_member_id uuid references public.members(id) on delete set null,
  sender_name text not null,
  body text not null,
  kind text not null default 'text' check (kind in ('text', 'recipe_card', 'voice')),
  recipe_id uuid references public.recipes(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 6. Shared Bento Gallery
create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  author_member_id uuid references public.members(id) on delete set null,
  author_name text not null,
  image_url text not null,
  caption text not null default '',
  kind text not null default 'dish' check (kind in ('dish', 'moment')),
  span text not null default 'square' check (span in ('tall', 'wide', 'square')),
  liked_by jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.gallery_comments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  photo_id uuid not null references public.gallery_photos(id) on delete cascade,
  author_name text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- 7. Useful In-App Point Ledger & Unlocks (non-competitive)
create table if not exists public.point_ledger (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  delta integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.member_unlocks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  reward_key text not null,
  unlocked_at timestamptz not null default now(),
  unique (household_id, member_id, reward_key)
);

-- 8. Indexes for fast household queries
create index if not exists idx_members_household on public.members(household_id);
create index if not exists idx_recipes_household on public.recipes(household_id, created_at desc);
create index if not exists idx_notes_household on public.notes(household_id, pinned desc, updated_at desc);
create index if not exists idx_messages_household on public.messages(household_id, created_at asc);
create index if not exists idx_gallery_household on public.gallery_photos(household_id, created_at desc);

-- 9. Grants & Row Level Security (only the 4 manually created authenticated family accounts can access)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_notes enable row level security;
alter table public.notes enable row level security;
alter table public.messages enable row level security;
alter table public.gallery_photos enable row level security;
alter table public.gallery_comments enable row level security;
alter table public.point_ledger enable row level security;
alter table public.member_unlocks enable row level security;

-- Private family policies: only authenticated users (the 4 manual accounts with public sign-up disabled)
create policy "household_auth_all" on public.households for all to authenticated using (true) with check (true);
create policy "members_auth_all" on public.members for all to authenticated using (true) with check (true);
create policy "recipes_auth_all" on public.recipes for all to authenticated using (true) with check (true);
create policy "recipe_notes_auth_all" on public.recipe_notes for all to authenticated using (true) with check (true);
create policy "notes_auth_all" on public.notes for all to authenticated using (true) with check (true);
create policy "messages_auth_all" on public.messages for all to authenticated using (true) with check (true);
create policy "gallery_photos_auth_all" on public.gallery_photos for all to authenticated using (true) with check (true);
create policy "gallery_comments_auth_all" on public.gallery_comments for all to authenticated using (true) with check (true);
create policy "point_ledger_auth_all" on public.point_ledger for all to authenticated using (true) with check (true);
create policy "member_unlocks_auth_all" on public.member_unlocks for all to authenticated using (true) with check (true);

-- 10. Storage Bucket for Dish & Family Gallery Photos
insert into storage.buckets (id, name, public)
values ('family-gallery', 'family-gallery', true)
on conflict (id) do nothing;

create policy "family_gallery_read"
on storage.objects for select
to authenticated
using (bucket_id = 'family-gallery');

create policy "family_gallery_upload"
on storage.objects for insert
to authenticated
with check (bucket_id = 'family-gallery');

create policy "family_gallery_update"
on storage.objects for update
to authenticated
using (bucket_id = 'family-gallery')
with check (bucket_id = 'family-gallery');

-- 11. Enable Realtime for Live Sync & WebRTC Signaling
alter publication supabase_realtime add table public.recipes;
alter publication supabase_realtime add table public.notes;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.gallery_photos;
alter publication supabase_realtime add table public.gallery_comments;
alter publication supabase_realtime add table public.members;

-- 12. Seed default household row so the app connects immediately
insert into public.households (code, name)
values ('BACON-HOME', 'BaconHouse')
on conflict (code) do nothing;
