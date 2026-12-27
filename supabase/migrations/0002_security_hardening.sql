-- BaconHouse — Migration 0002: Production Security Hardening, Private Storage & Server-Side Coin RPCs
-- Run this script once in your Supabase Dashboard -> SQL Editor (idempotent / safe to re-run).

-- 1. Performance Indexes for RLS & Daily Coin Rate-Limiting
create index if not exists idx_members_auth_user_id on public.members(auth_user_id);
create index if not exists idx_point_ledger_member_reason_day
  on public.point_ledger(member_id, reason, created_at desc);

-- 2. Strict Household Authorization Helpers (never uses user_metadata; uses cached (select auth.uid()))
create or replace function public.is_authenticated_family_member()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.members m
    where m.auth_user_id = (select auth.uid())
  );
$$;

create or replace function public.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.members m
    where m.household_id = p_household_id
      and m.auth_user_id = (select auth.uid())
  );
$$;

create or replace function public.can_bootstrap_join_household(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    (select auth.uid()) is not null
    and not exists (
      select 1 from public.members m where m.auth_user_id = (select auth.uid())
    )
    and (
      select count(*) from public.members m where m.household_id = p_household_id
    ) < 4;
$$;

revoke all on function public.is_authenticated_family_member() from public, anon;
revoke all on function public.is_household_member(uuid) from public, anon;
revoke all on function public.can_bootstrap_join_household(uuid) from public, anon;

grant execute on function public.is_authenticated_family_member() to authenticated;
grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.can_bootstrap_join_household(uuid) to authenticated;

-- 3. Lock Down Direct Client Tampering of members.points / household_id / auth_user_id
create or replace function public.protect_member_sensitive_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_setting('baconhouse.allow_points_write', true) is distinct from '1' then
    -- Prevent direct REST API updates from forging Coin balance or hijacking ownership
    new.points := old.points;
    new.household_id := old.household_id;
    new.auth_user_id := old.auth_user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_member_sensitive_columns on public.members;
create trigger trg_protect_member_sensitive_columns
before update on public.members
for each row execute function public.protect_member_sensitive_columns();

-- 4. Atomic Server-Side Coin Earning RPC (with DB-Enforced Daily Caps)
create or replace function public.award_member_coins(p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.members%rowtype;
  v_delta integer;
  v_daily_cap integer;
  v_today_count integer;
  v_new_points integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  end if;

  select * into v_member
  from public.members
  where auth_user_id = v_uid
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'member_not_found');
  end if;

  case p_action
    when 'new_recipe' then v_delta := 30; v_daily_cap := 5;
    when 'gallery_photo' then v_delta := 20; v_daily_cap := 5;
    when 'new_note' then v_delta := 15; v_daily_cap := 5;
    when 'finish_cook' then v_delta := 15; v_daily_cap := 2;
    when 'daily_chat' then v_delta := 5; v_daily_cap := 1;
    when 'recipe_tip' then v_delta := 5; v_daily_cap := 3;
    when 'gallery_comment' then v_delta := 5; v_daily_cap := 3;
    else
      return jsonb_build_object('ok', false, 'reason', 'invalid_action');
  end case;

  select count(*) into v_today_count
  from public.point_ledger
  where member_id = v_member.id
    and reason = p_action
    and created_at >= date_trunc('day', now());

  if v_today_count >= v_daily_cap then
    return jsonb_build_object(
      'ok', false,
      'capped', true,
      'points', v_member.points
    );
  end if;

  perform set_config('baconhouse.allow_points_write', '1', true);

  v_new_points := greatest(0, v_member.points + v_delta);

  update public.members
  set points = v_new_points
  where id = v_member.id;

  insert into public.point_ledger (household_id, member_id, delta, reason)
  values (v_member.household_id, v_member.id, v_delta, p_action);

  return jsonb_build_object(
    'ok', true,
    'delta', v_delta,
    'points', v_new_points
  );
end;
$$;

-- 5. Atomic Server-Side Bacon Boutique Purchase RPC (Server Price Table + Row Lock)
create or replace function public.buy_bacon_accessory(p_item_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.members%rowtype;
  v_cost integer;
  v_reward_key text := 'bacon:' || trim(p_item_id);
  v_already_owned boolean;
  v_new_points integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  end if;

  case trim(p_item_id)
    -- 5 Hats
    when 'hat_cap' then v_cost := 140;
    when 'hat_chef' then v_cost := 160;
    when 'hat_straw' then v_cost := 190;
    when 'hat_beret' then v_cost := 230;
    when 'hat_crown' then v_cost := 420;
    -- 5 Outfits
    when 'outfit_bandana' then v_cost := 120;
    when 'outfit_apron' then v_cost := 180;
    when 'outfit_sweater' then v_cost := 260;
    when 'outfit_hoodie' then v_cost := 280;
    when 'outfit_tux' then v_cost := 340;
    -- 5 Shoes
    when 'shoes_socks' then v_cost := 120;
    when 'shoes_sneakers' then v_cost := 170;
    when 'shoes_rainboots' then v_cost := 200;
    when 'shoes_slippers' then v_cost := 240;
    when 'shoes_loafers' then v_cost := 300;
    else
      return jsonb_build_object('ok', false, 'reason', 'unknown_item');
  end case;

  select * into v_member
  from public.members
  where auth_user_id = v_uid
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'member_not_found');
  end if;

  select exists (
    select 1
    from public.member_unlocks
    where household_id = v_member.household_id
      and member_id = v_member.id
      and reward_key = v_reward_key
  ) into v_already_owned;

  if v_already_owned then
    return jsonb_build_object('ok', true, 'already_owned', true, 'points', v_member.points);
  end if;

  if v_member.points < v_cost then
    return jsonb_build_object('ok', false, 'reason', 'insufficient_coins', 'points', v_member.points);
  end if;

  perform set_config('baconhouse.allow_points_write', '1', true);

  v_new_points := v_member.points - v_cost;

  update public.members
  set points = v_new_points
  where id = v_member.id;

  insert into public.member_unlocks (household_id, member_id, reward_key)
  values (v_member.household_id, v_member.id, v_reward_key)
  on conflict (household_id, member_id, reward_key) do nothing;

  insert into public.point_ledger (household_id, member_id, delta, reason)
  values (v_member.household_id, v_member.id, -v_cost, v_reward_key);

  return jsonb_build_object('ok', true, 'points', v_new_points, 'cost', v_cost);
end;
$$;

revoke all on function public.award_member_coins(text) from public, anon;
revoke all on function public.buy_bacon_accessory(text) from public, anon;
grant execute on function public.award_member_coins(text) to authenticated;
grant execute on function public.buy_bacon_accessory(text) to authenticated;

-- 6. Replace Permissive `USING (true)` Policies with Household & Ownership Policies
drop policy if exists "household_auth_all" on public.households;
drop policy if exists "households_select_family" on public.households;
create policy "households_select_family"
  on public.households for select
  to authenticated
  using (
    public.is_household_member(id)
    or public.can_bootstrap_join_household(id)
  );

drop policy if exists "members_auth_all" on public.members;
drop policy if exists "members_select_household" on public.members;
drop policy if exists "members_insert_self" on public.members;
drop policy if exists "members_update_self" on public.members;

create policy "members_select_household"
  on public.members for select
  to authenticated
  using (
    public.is_household_member(household_id)
    or auth_user_id = (select auth.uid())
  );

create policy "members_insert_self"
  on public.members for insert
  to authenticated
  with check (
    auth_user_id = (select auth.uid())
    and public.can_bootstrap_join_household(household_id)
  );

create policy "members_update_self"
  on public.members for update
  to authenticated
  using (auth_user_id = (select auth.uid()))
  with check (auth_user_id = (select auth.uid()));

drop policy if exists "recipes_auth_all" on public.recipes;
drop policy if exists "recipes_household_all" on public.recipes;
create policy "recipes_household_all"
  on public.recipes for all
  to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

drop policy if exists "recipe_notes_auth_all" on public.recipe_notes;
drop policy if exists "recipe_notes_household_all" on public.recipe_notes;
create policy "recipe_notes_household_all"
  on public.recipe_notes for all
  to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

drop policy if exists "notes_auth_all" on public.notes;
drop policy if exists "notes_household_all" on public.notes;
create policy "notes_household_all"
  on public.notes for all
  to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

drop policy if exists "messages_auth_all" on public.messages;
drop policy if exists "messages_household_all" on public.messages;
create policy "messages_household_all"
  on public.messages for all
  to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

drop policy if exists "gallery_photos_auth_all" on public.gallery_photos;
drop policy if exists "gallery_photos_household_all" on public.gallery_photos;
create policy "gallery_photos_household_all"
  on public.gallery_photos for all
  to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

drop policy if exists "gallery_comments_auth_all" on public.gallery_comments;
drop policy if exists "gallery_comments_household_all" on public.gallery_comments;
create policy "gallery_comments_household_all"
  on public.gallery_comments for all
  to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

drop policy if exists "point_ledger_auth_all" on public.point_ledger;
drop policy if exists "point_ledger_select_household" on public.point_ledger;
create policy "point_ledger_select_household"
  on public.point_ledger for select
  to authenticated
  using (public.is_household_member(household_id));

drop policy if exists "member_unlocks_auth_all" on public.member_unlocks;
drop policy if exists "member_unlocks_select_household" on public.member_unlocks;
create policy "member_unlocks_select_household"
  on public.member_unlocks for select
  to authenticated
  using (public.is_household_member(household_id));

-- 7. Private Family Storage Bucket (5 MB cap, images only, signed URLs + DELETE cleanup policy)
update storage.buckets
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'family-gallery';

drop policy if exists "family_gallery_read" on storage.objects;
drop policy if exists "family_gallery_upload" on storage.objects;
drop policy if exists "family_gallery_update" on storage.objects;
drop policy if exists "family_gallery_delete" on storage.objects;

create policy "family_gallery_read"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'family-gallery' and public.is_authenticated_family_member());

create policy "family_gallery_upload"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'family-gallery' and public.is_authenticated_family_member());

create policy "family_gallery_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'family-gallery' and public.is_authenticated_family_member())
  with check (bucket_id = 'family-gallery' and public.is_authenticated_family_member());

create policy "family_gallery_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'family-gallery' and public.is_authenticated_family_member());

-- 8. Ensure recipe_notes & member_unlocks broadcast Realtime updates too
do $$
begin
  alter publication supabase_realtime add table public.recipe_notes;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.member_unlocks;
exception when duplicate_object then null;
end $$;
