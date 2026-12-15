-- ============================================================
-- MR.RIDER · Migration 30 · MEMBER LISTINGS
--
-- Riders list their own items for sale. The club checks each one for
-- condition and authenticity, and only then does it appear under Daily
-- Listings, with its price, the seller's details and a Verified badge.
--
--   submitted ──► published ──► sold
--      │  ▲           │
--      ▼  │           ├──► needs_info  (the club asks for more)
--   needs_info        └──► withdrawn   (the seller takes it down)
--      │
--      └──► rejected
--
-- How it is kept safe:
--   1. Nobody writes to these tables directly, not even a signed-in
--      rider. Every change goes through a function below that checks who
--      is asking, what they sent and whether the step is allowed.
--   2. What the public may see (member_listings) and what it may not
--      (member_listing_private: phone, proof of purchase, serial number)
--      are two tables, so no query on the public one can leak the other.
--   3. The seller's phone number is only given to a signed-in rider, one
--      listing at a time, at most 30 listings a day (listing_contact).
--   4. Files are uploaded to a PRIVATE bucket. On approval the admin's
--      screen makes a clean copy of each photo in the public bucket, so
--      what the club approved is exactly what visitors see; changing the
--      listing afterwards takes it down until it is approved again.
--   5. Approval is tied to the revision the admin was looking at. If the
--      seller changed it meanwhile, the approval is refused.
--   6. Every step is recorded in member_listing_events with who did it.
--
-- Who may list is a setting in /admin → Listings (site_settings
-- .listings_access): anyone with an account, approved members only, or
-- nobody. Starts at anyone with an account. An account the club has
-- rejected in the Accounts tab can never list.
--
-- Depends on: 07 + 08 (profiles, is_super_admin), 12 (categories),
--             13 (storage), 29 (site_settings).
-- Idempotent: safe to run more than once. Changes no existing table
-- except one new column on site_settings, and deletes nothing.
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('public.is_super_admin()') is null then
    raise exception 'Run 08_superadmin.sql first (public.is_super_admin() is missing).';
  end if;
  if to_regclass('public.site_settings') is null then
    raise exception 'Run 29_launch_countdown.sql first (public.site_settings is missing).';
  end if;
end $$;

-- ------------------------------------------------------------
-- PART 1 · Who may list
-- ------------------------------------------------------------

alter table public.site_settings
  add column if not exists listings_access text not null default 'accounts';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_settings'::regclass
      and conname = 'site_settings_listings_access_ok'
  ) then
    alter table public.site_settings
      add constraint site_settings_listings_access_ok
      check (listings_access in ('accounts', 'members', 'closed'));
  end if;
end $$;

comment on column public.site_settings.listings_access is
  'Who may submit items for sale: accounts = anyone signed in, members = approved accounts only, closed = nobody. Edited in /admin → Listings.';

grant update (listings_access) on public.site_settings to authenticated;

-- ------------------------------------------------------------
-- PART 2 · Tables
-- ------------------------------------------------------------

-- What visitors may see once an item is published.
create table if not exists public.member_listings (
  id            uuid primary key default gen_random_uuid(),
  seller_id     uuid not null references public.profiles(id) on delete cascade,
  status        text not null default 'submitted'
                check (status in ('submitted', 'needs_info', 'published', 'rejected', 'sold', 'withdrawn')),
  revision      int  not null default 1,
  title         text not null check (char_length(title) between 3 and 100),
  category      text references public.categories(slug) on update cascade on delete set null,
  brand         text not null default '' check (char_length(brand) <= 60),
  model         text not null default '' check (char_length(model) <= 80),
  size          text not null default '' check (char_length(size) <= 40),
  year          int  check (year between 1950 and 2100),
  condition     text not null check (condition in ('new', 'like-new', 'good', 'fair')),
  usage         text not null default '' check (char_length(usage) <= 200),
  description   text not null check (char_length(description) between 20 and 4000),
  price         numeric(12,2) not null check (price > 0 and price <= 100000000),
  -- Approved photos only: object paths in the public listing-photos bucket.
  photos        text[] not null default '{}' check (coalesce(array_length(photos, 1), 0) <= 8),
  seller_name   text not null check (char_length(seller_name) between 2 and 80),
  seller_city   text not null check (char_length(seller_city) between 2 and 80),
  submitted_at  timestamptz not null default now(),
  published_at  timestamptz,
  sold_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint member_listings_published_has_date
    check (status not in ('published', 'sold') or published_at is not null)
);

comment on table public.member_listings is
  'Items riders are selling. Only published and sold rows are public. Written only through the functions in migration 30.';

-- What only the seller and the club may see.
create table if not exists public.member_listing_private (
  listing_id    uuid primary key references public.member_listings(id) on delete cascade,
  phone         text not null check (phone ~ '^\+?[0-9][0-9 ()-]{6,19}$'),
  whatsapp      boolean not null default false,
  -- Object paths in the private listing-uploads bucket.
  upload_photos text[] not null check (array_length(upload_photos, 1) between 1 and 8),
  proof_files   text[] not null default '{}' check (coalesce(array_length(proof_files, 1), 0) <= 4),
  serial_number text not null default '' check (char_length(serial_number) <= 80),
  proof_note    text not null default '' check (char_length(proof_note) <= 1000),
  -- The club's latest message to the seller: what is missing, or why not.
  review_note   text not null default '' check (char_length(review_note) <= 1000),
  -- When the seller confirmed the item is genuine and agreed to their
  -- details being shown. Renewed every time they submit.
  agreed_at     timestamptz not null default now()
);

comment on table public.member_listing_private is
  'Phone, proof of purchase and the club''s note for a listing. Never public: the seller and the admin only.';

-- What happened to each listing, and who did it.
create table if not exists public.member_listing_events (
  id          bigint generated always as identity primary key,
  listing_id  uuid not null references public.member_listings(id) on delete cascade,
  actor_id    uuid references public.profiles(id) on delete set null,
  actor_role  text not null check (actor_role in ('seller', 'admin')),
  action      text not null check (action in
                ('submitted', 'resubmitted', 'withdrawn', 'sold', 'published', 'relisted', 'needs_info', 'rejected')),
  note        text not null default '' check (char_length(note) <= 1000),
  -- The checks the admin ticked when publishing.
  checks      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  -- Claimed once by claim_listing_event(), so an event emails once.
  notified_at timestamptz
);

comment on table public.member_listing_events is
  'History of every listing: who submitted, approved, rejected or sold it, and when. Admin only.';

-- Who asked for which seller's number. Keeps the numbers from being
-- collected in bulk.
create table if not exists public.member_listing_contact_views (
  listing_id  uuid not null references public.member_listings(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (listing_id, user_id)
);

comment on table public.member_listing_contact_views is
  'Which signed-in riders were shown a seller''s phone number. Written only by listing_contact().';

create index if not exists member_listings_public_idx
  on public.member_listings (published_at desc, id) where status = 'published';
create index if not exists member_listings_queue_idx
  on public.member_listings (status, submitted_at desc, id);
create index if not exists member_listings_seller_idx
  on public.member_listings (seller_id, created_at desc);
create index if not exists member_listings_category_idx
  on public.member_listings (category);
create index if not exists member_listing_events_listing_idx
  on public.member_listing_events (listing_id, id desc);
create index if not exists member_listing_events_actor_idx
  on public.member_listing_events (actor_id, created_at desc);
create index if not exists member_listing_contact_views_user_idx
  on public.member_listing_contact_views (user_id, created_at desc);

-- ------------------------------------------------------------
-- PART 3 · Who may read what
--
-- Supabase grants everything on a new table to the browser roles by
-- default, so everything is taken away first and only reading given back.
-- ------------------------------------------------------------

alter table public.member_listings              enable row level security;
alter table public.member_listing_private       enable row level security;
alter table public.member_listing_events        enable row level security;
alter table public.member_listing_contact_views enable row level security;

revoke all on public.member_listings              from anon, authenticated;
revoke all on public.member_listing_private       from anon, authenticated;
revoke all on public.member_listing_events        from anon, authenticated;
revoke all on public.member_listing_contact_views from anon, authenticated;

-- A visitor never needs to know which account is behind a listing, so
-- seller_id is left out of what anon may select.
grant select (
  id, status, title, category, brand, model, size, year, condition, usage,
  description, price, photos, seller_name, seller_city, published_at, sold_at
) on public.member_listings to anon;
grant select on public.member_listings        to authenticated;
grant select on public.member_listing_private to authenticated;
grant select on public.member_listing_events  to authenticated;

drop policy if exists "visitors read published listings" on public.member_listings;
create policy "visitors read published listings" on public.member_listings
  for select to anon
  using (status in ('published', 'sold'));

drop policy if exists "riders read published and own listings" on public.member_listings;
create policy "riders read published and own listings" on public.member_listings
  for select to authenticated
  using (
    status in ('published', 'sold')
    or seller_id = (select auth.uid())
    or (select public.is_super_admin())
  );

drop policy if exists "seller and admin read private details" on public.member_listing_private;
create policy "seller and admin read private details" on public.member_listing_private
  for select to authenticated
  using (
    (select public.is_super_admin())
    or exists (
      select 1 from public.member_listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  );

drop policy if exists "admin reads listing history" on public.member_listing_events;
create policy "admin reads listing history" on public.member_listing_events
  for select to authenticated
  using ((select public.is_super_admin()));

-- member_listing_contact_views: no policy at all, so nobody reads it
-- through the API. listing_contact() is its only user.

-- ------------------------------------------------------------
-- PART 4 · Helpers
-- ------------------------------------------------------------

-- Tidy one line of text: control characters become spaces, text-direction
-- tricks are removed, and the ends are trimmed. The joiners Sinhala and
-- Tamil need are left alone.
create or replace function public.listing_line(t text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select btrim(regexp_replace(regexp_replace(
    coalesce(t, ''), '[‪-‮⁦-⁩]', '', 'g'),
    '[[:cntrl:][:space:]]+', ' ', 'g'));
$$;

-- The same for text with paragraphs: line breaks are kept.
create or replace function public.listing_text(t text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select btrim(regexp_replace(regexp_replace(
    replace(coalesce(t, ''), E'\r\n', E'\n'),
    '[\u0001-\u0009\u000B-\u001F\u007F‪-‮⁦-⁩]', '', 'g'),
    '\n{3,}', E'\n\n', 'g'), E' \n');
$$;

-- A JSON array of strings as text[]; anything else is an empty array.
create or replace function public.listing_paths(j jsonb)
returns text[]
language sql
immutable
set search_path = pg_catalog
as $$
  select case when jsonb_typeof(j) = 'array'
    then array(select jsonb_array_elements_text(j))
    else '{}'::text[] end;
$$;

-- ------------------------------------------------------------
-- PART 5 · The seller's side
-- ------------------------------------------------------------

-- Submit a new item (p_listing null) or send a changed one back for
-- review. Returns the listing id, the event id for the email, and any
-- public photos that are no longer used, for the browser to delete.
create or replace function public.submit_member_listing(p_listing uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_profile public.profiles;
  v_access  text;
  v_old     public.member_listings;
  v_new     public.member_listings;
  v_event   bigint;
  v_title   text := public.listing_line(p ->> 'title');
  v_cat     text := nullif(public.listing_line(p ->> 'category'), '');
  v_brand   text := public.listing_line(p ->> 'brand');
  v_model   text := public.listing_line(p ->> 'model');
  v_size    text := public.listing_line(p ->> 'size');
  v_year    text := public.listing_line(p ->> 'year');
  v_cond    text := p ->> 'condition';
  v_usage   text := public.listing_line(p ->> 'usage');
  v_desc    text := public.listing_text(p ->> 'description');
  v_price   text := public.listing_line(p ->> 'price');
  v_name    text := public.listing_line(p ->> 'seller_name');
  v_city    text := public.listing_line(p ->> 'seller_city');
  v_phone   text := public.listing_line(p ->> 'phone');
  v_serial  text := public.listing_line(p ->> 'serial_number');
  v_note    text := public.listing_text(p ->> 'proof_note');
  v_photos  text[] := public.listing_paths(p -> 'photos');
  v_proof   text[] := public.listing_paths(p -> 'proof_files');
begin
  if v_uid is null then
    raise exception 'Sign in to list an item.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Your account is not set up yet. Sign out, sign in again and retry.';
  end if;
  if v_profile.status = 'rejected' then
    raise exception 'This account cannot list items. Please contact the club.';
  end if;

  -- One submission at a time per rider, so two tabs cannot slip past the
  -- limits together.
  perform pg_advisory_xact_lock(hashtextextended('member-listing:' || v_uid::text, 0));

  if p_listing is not null then
    select * into v_old from public.member_listings
     where id = p_listing and seller_id = v_uid
     for update;
    if not found then
      raise exception 'That listing was not found in your account.';
    end if;
    if v_old.status not in ('submitted', 'needs_info', 'published', 'withdrawn') then
      raise exception 'This listing is closed and cannot be changed. List the item again instead.';
    end if;
  end if;

  if p_listing is null or v_old.status = 'withdrawn' then
    select listings_access into v_access from public.site_settings where id = 1;
    if coalesce(v_access, 'accounts') = 'closed' then
      raise exception 'The club is not taking new listings at the moment.';
    end if;
    if v_access = 'members' and v_profile.status <> 'active' and not v_profile.is_admin then
      raise exception 'Only approved members can list items. Apply for membership first.';
    end if;
    if (select count(*) from public.member_listings
         where seller_id = v_uid and status in ('submitted', 'needs_info', 'published')) >= 20 then
      raise exception 'You have 20 items listed or in review. Mark some as sold or withdraw them first.';
    end if;
  end if;

  if (select count(*) from public.member_listing_events
       where actor_id = v_uid and action in ('submitted', 'resubmitted')
         and created_at > now() - interval '1 day') >= 15 then
    raise exception 'You have sent 15 listings for review today. Please try again tomorrow.';
  end if;

  -- The item
  if char_length(v_title) not between 3 and 100 then
    raise exception 'Give the item a title of 3 to 100 characters.';
  end if;
  if v_cat is not null and not exists (select 1 from public.categories where slug = v_cat) then
    raise exception 'Pick a category from the list.';
  end if;
  if char_length(v_brand) > 60 or char_length(v_model) > 80 or char_length(v_size) > 40 then
    raise exception 'Brand, model or size is too long.';
  end if;
  if v_year <> '' and (v_year !~ '^[0-9]{4}$'
       or v_year::int not between 1950 and extract(year from now())::int + 1) then
    raise exception 'Enter the year as four digits, for example 2023.';
  end if;
  if v_cond is null or v_cond not in ('new', 'like-new', 'good', 'fair') then
    raise exception 'Pick the condition of the item.';
  end if;
  if char_length(v_usage) > 200 then
    raise exception 'Keep "how much it has been used" under 200 characters.';
  end if;
  if char_length(v_desc) not between 20 and 4000 then
    raise exception 'Describe the item in 20 to 4,000 characters.';
  end if;
  if v_price !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$'
     or v_price::numeric <= 0 or v_price::numeric > 100000000 then
    raise exception 'Enter the price in rupees, numbers only.';
  end if;

  -- The seller
  if char_length(v_name) not between 2 and 80 then
    raise exception 'Enter the name buyers should see.';
  end if;
  if char_length(v_city) not between 2 and 80 then
    raise exception 'Enter the city or town the item is in.';
  end if;
  if v_phone !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
    raise exception 'Enter a valid phone number.';
  end if;
  if coalesce(p ->> 'agree', '') <> 'true' then
    raise exception 'Confirm the item is genuine and agree to your details being shown.';
  end if;

  -- The files: uploaded by this rider, under names the form generates,
  -- and really there.
  if coalesce(array_length(v_photos, 1), 0) not between 1 and 8 then
    raise exception 'Add between 1 and 8 photos.';
  end if;
  if coalesce(array_length(v_proof, 1), 0) > 4 then
    raise exception 'Add at most 4 proof files.';
  end if;
  if exists (select 1 from unnest(v_photos) f
              where f is null or f !~ ('^' || v_uid::text || '/[A-Za-z0-9-]{8,64}\.jpg$'))
     or exists (select 1 from unnest(v_proof) f
              where f is null or f !~ ('^' || v_uid::text || '/[A-Za-z0-9-]{8,64}\.(jpg|pdf)$'))
     or (select count(distinct f) from unnest(v_photos || v_proof) f)
        <> coalesce(array_length(v_photos || v_proof, 1), 0)
     or (select count(*) from storage.objects o
          where o.bucket_id = 'listing-uploads' and o.name = any(v_photos || v_proof))
        <> coalesce(array_length(v_photos || v_proof, 1), 0) then
    raise exception 'Some files did not upload properly. Remove them and add them again.';
  end if;
  if char_length(v_serial) > 80 or char_length(v_note) > 1000 then
    raise exception 'The serial number or proof note is too long.';
  end if;
  if coalesce(array_length(v_proof, 1), 0) = 0 and v_serial = '' and char_length(v_note) < 10 then
    raise exception 'Show the item is genuine: add a receipt or a photo of the serial number, or explain where you bought it.';
  end if;

  if p_listing is null then
    insert into public.member_listings (
      seller_id, title, category, brand, model, size, year, condition, usage,
      description, price, seller_name, seller_city
    ) values (
      v_uid, v_title, v_cat, v_brand, v_model, v_size, nullif(v_year, '')::int, v_cond, v_usage,
      v_desc, v_price::numeric, v_name, v_city
    ) returning * into v_new;

    insert into public.member_listing_private (
      listing_id, phone, whatsapp, upload_photos, proof_files, serial_number, proof_note
    ) values (
      v_new.id, v_phone, coalesce(p ->> 'whatsapp', '') = 'true', v_photos, v_proof, v_serial, v_note
    );
  else
    update public.member_listings set
      status = 'submitted', revision = revision + 1,
      title = v_title, category = v_cat, brand = v_brand, model = v_model, size = v_size,
      year = nullif(v_year, '')::int, condition = v_cond, usage = v_usage,
      description = v_desc, price = v_price::numeric,
      seller_name = v_name, seller_city = v_city,
      photos = '{}', submitted_at = now(), updated_at = now()
    where id = p_listing
    returning * into v_new;

    update public.member_listing_private set
      phone = v_phone, whatsapp = coalesce(p ->> 'whatsapp', '') = 'true',
      upload_photos = v_photos, proof_files = v_proof,
      serial_number = v_serial, proof_note = v_note,
      review_note = '', agreed_at = now()
    where listing_id = p_listing;
  end if;

  insert into public.member_listing_events (listing_id, actor_id, actor_role, action)
  values (v_new.id, v_uid, 'seller', case when p_listing is null then 'submitted' else 'resubmitted' end)
  returning id into v_event;

  return jsonb_build_object(
    'id', v_new.id, 'event_id', v_event,
    'remove_photos', to_jsonb(coalesce(v_old.photos, '{}'::text[]))
  );
end;
$$;

-- The seller takes an item down, or marks it as sold.
create or replace function public.close_my_listing(p_listing uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_old   public.member_listings;
  v_event bigint;
begin
  if v_uid is null then
    raise exception 'Sign in first.';
  end if;

  select * into v_old from public.member_listings
   where id = p_listing and seller_id = v_uid
   for update;
  if not found then
    raise exception 'That listing was not found in your account.';
  end if;

  if p_action = 'sold' and v_old.status = 'published' then
    update public.member_listings
       set status = 'sold', sold_at = now(), updated_at = now()
     where id = p_listing;
  elsif p_action = 'withdrawn' and v_old.status in ('submitted', 'needs_info', 'published') then
    update public.member_listings
       set status = 'withdrawn', photos = '{}', revision = revision + 1, updated_at = now()
     where id = p_listing;
  else
    raise exception 'That is not possible for this listing any more. Refresh the page.';
  end if;

  insert into public.member_listing_events (listing_id, actor_id, actor_role, action)
  values (p_listing, v_uid, 'seller', p_action)
  returning id into v_event;

  return jsonb_build_object(
    'id', p_listing, 'event_id', v_event,
    'remove_photos', case when p_action = 'withdrawn' then to_jsonb(v_old.photos) else '[]'::jsonb end
  );
end;
$$;

-- ------------------------------------------------------------
-- PART 6 · The club's side
-- ------------------------------------------------------------

-- p_revision is the revision the admin was looking at. p_photos are the
-- clean public copies made just before publishing.
create or replace function public.review_member_listing(
  p_listing  uuid,
  p_revision int,
  p_action   text,
  p_note     text default '',
  p_checks   jsonb default '{}'::jsonb,
  p_photos   text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old    public.member_listings;
  v_note   text := public.listing_text(p_note);
  v_photos text[] := coalesce(p_photos, '{}'::text[]);
  v_checks jsonb := '{}'::jsonb;
  v_remove text[] := '{}'::text[];
  v_event  bigint;
begin
  if not public.is_super_admin() then
    raise exception 'Only the club admin can review listings.' using errcode = '42501';
  end if;

  select * into v_old from public.member_listings where id = p_listing for update;
  if not found then
    raise exception 'That listing no longer exists.';
  end if;
  if v_old.revision is distinct from p_revision then
    raise exception 'The seller changed this listing after you opened it. Refresh and check it again.';
  end if;
  if char_length(v_note) > 1000 then
    raise exception 'Keep the message to the seller under 1,000 characters.';
  end if;

  if p_action = 'published' and v_old.status in ('submitted', 'needs_info', 'rejected') then
    if coalesce(p_checks ->> 'condition', '') <> 'true'
       or coalesce(p_checks ->> 'genuine', '') <> 'true'
       or coalesce(p_checks ->> 'details', '') <> 'true' then
      raise exception 'Tick all three checks before publishing.';
    end if;
    v_checks := '{"condition": true, "genuine": true, "details": true}'::jsonb;
    if coalesce(array_length(v_photos, 1), 0) not between 1 and 8
       or exists (select 1 from unnest(v_photos) f
                   where f is null or f !~ ('^' || p_listing::text || '/[A-Za-z0-9-]{8,64}\.jpg$'))
       or (select count(distinct o.name) from storage.objects o
            where o.bucket_id = 'listing-photos' and o.name = any(v_photos))
          <> array_length(v_photos, 1) then
      raise exception 'The photos could not be published. Please try again.';
    end if;
    v_remove := array(select f from unnest(v_old.photos) f where f <> all(v_photos));
    update public.member_listings
       set status = 'published', photos = v_photos, published_at = now(), sold_at = null, updated_at = now()
     where id = p_listing;
    update public.member_listing_private set review_note = '' where listing_id = p_listing;

  elsif p_action = 'relisted' and v_old.status = 'sold' then
    update public.member_listings
       set status = 'published', sold_at = null, updated_at = now()
     where id = p_listing;

  elsif p_action = 'sold' and v_old.status = 'published' then
    update public.member_listings
       set status = 'sold', sold_at = now(), updated_at = now()
     where id = p_listing;

  elsif (p_action = 'needs_info' and v_old.status in ('submitted', 'published'))
     or (p_action = 'rejected' and v_old.status in ('submitted', 'needs_info', 'published')) then
    if char_length(v_note) < 5 then
      raise exception 'Write a short message so the seller knows why.';
    end if;
    v_remove := v_old.photos;
    update public.member_listings
       set status = p_action, photos = '{}', updated_at = now()
     where id = p_listing;
    update public.member_listing_private set review_note = v_note where listing_id = p_listing;

  else
    raise exception 'That is not possible for this listing any more. Refresh the page.';
  end if;

  insert into public.member_listing_events (listing_id, actor_id, actor_role, action, note, checks)
  values (p_listing, (select auth.uid()), 'admin', p_action, v_note, v_checks)
  returning id into v_event;

  return jsonb_build_object('id', p_listing, 'event_id', v_event, 'remove_photos', to_jsonb(v_remove));
end;
$$;

-- ------------------------------------------------------------
-- PART 7 · The seller's number, for a signed-in buyer
-- ------------------------------------------------------------

create or replace function public.listing_contact(p_listing uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_seller uuid;
  v_phone  text;
  v_wa     boolean;
begin
  if v_uid is null then
    raise exception 'Sign in to see the seller''s number.';
  end if;

  select l.seller_id, d.phone, d.whatsapp into v_seller, v_phone, v_wa
    from public.member_listings l
    join public.member_listing_private d on d.listing_id = l.id
   where l.id = p_listing and l.status = 'published';
  if not found then
    raise exception 'This item is no longer for sale.';
  end if;

  if v_uid <> v_seller and not public.is_super_admin() then
    perform pg_advisory_xact_lock(hashtextextended('listing-contact:' || v_uid::text, 0));
    if not exists (select 1 from public.member_listing_contact_views
                    where listing_id = p_listing and user_id = v_uid)
       and (select count(*) from public.member_listing_contact_views
             where user_id = v_uid and created_at > now() - interval '1 day') >= 30 then
      raise exception 'You have looked up 30 sellers today. Please try again tomorrow.';
    end if;
    insert into public.member_listing_contact_views (listing_id, user_id)
    values (p_listing, v_uid)
    on conflict (listing_id, user_id) do nothing;
  end if;

  return jsonb_build_object('phone', v_phone, 'whatsapp', v_wa);
end;
$$;

-- ------------------------------------------------------------
-- PART 8 · Email, once per event
--
-- The website's /api/listings/notify calls this as the person who made
-- the change. It hands back what the email needs exactly once, within ten
-- minutes, and only to that person.
-- ------------------------------------------------------------

create or replace function public.claim_listing_event(p_event bigint)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.member_listing_events;
  v_out   jsonb;
begin
  update public.member_listing_events
     set notified_at = now()
   where id = p_event
     and actor_id = (select auth.uid())
     and notified_at is null
     and created_at > now() - interval '10 minutes'
  returning * into v_event;
  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'listing_id', l.id, 'action', v_event.action, 'actor_role', v_event.actor_role,
    'note', v_event.note, 'title', l.title, 'price', l.price,
    'seller_name', l.seller_name, 'seller_city', l.seller_city, 'seller_email', p.email
  ) into v_out
  from public.member_listings l
  join public.profiles p on p.id = l.seller_id
  where l.id = v_event.listing_id;
  return v_out;
end;
$$;

-- ------------------------------------------------------------
-- PART 9 · File storage
-- ------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  -- What sellers upload: private, JPEG photos (the form converts them) and
  -- PDF receipts, 5 MB each.
  ('listing-uploads', 'listing-uploads', false, 5242880, array['image/jpeg', 'application/pdf']),
  -- Approved photos: public, written by the admin only.
  ('listing-photos', 'listing-photos', true, 3145728, array['image/jpeg'])
on conflict (id) do update set
  public             = excluded.public,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- How many files this rider uploaded in the last day. Used in the upload
-- rule, which runs as the rider.
create or replace function public.my_listing_uploads_today()
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*) from storage.objects
  where bucket_id = 'listing-uploads'
    and name like (select auth.uid())::text || '/%'
    and created_at > now() - interval '1 day';
$$;

-- Is this file part of one of my listings that is live, sold or in review?
-- Those cannot be deleted: they are what the club checked.
create or replace function public.my_listing_file_in_use(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.member_listings l
    join public.member_listing_private d on d.listing_id = l.id
    where l.seller_id = (select auth.uid())
      and l.status not in ('withdrawn', 'rejected')
      and (p_name = any(d.upload_photos) or p_name = any(d.proof_files))
  );
$$;

-- Does this public photo belong to a listing of mine that is off the site?
create or replace function public.my_listing_photo_is_old(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.member_listings l
    where l.id::text = split_part(p_name, '/', 1)
      and l.seller_id = (select auth.uid())
      and l.status not in ('published', 'sold')
  );
$$;

drop policy if exists "sellers upload listing files" on storage.objects;
create policy "sellers upload listing files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'listing-uploads'
    and name ~ ('^' || (select auth.uid())::text || '/[A-Za-z0-9-]{8,64}\.(jpg|pdf)$')
    and (select public.my_listing_uploads_today()) < 100
  );

drop policy if exists "sellers and admin read listing files" on storage.objects;
create policy "sellers and admin read listing files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'listing-uploads'
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or (select public.is_super_admin())
    )
  );

drop policy if exists "sellers and admin delete listing files" on storage.objects;
create policy "sellers and admin delete listing files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'listing-uploads'
    and (
      (
        split_part(name, '/', 1) = (select auth.uid())::text
        and not public.my_listing_file_in_use(name)
      )
      or (select public.is_super_admin())
    )
  );

drop policy if exists "admin publishes listing photos" on storage.objects;
create policy "admin publishes listing photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9-]{8,64}\.jpg$'
    and (select public.is_super_admin())
  );

drop policy if exists "admin and seller see old listing photos" on storage.objects;
create policy "admin and seller see old listing photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'listing-photos'
    and ((select public.is_super_admin()) or public.my_listing_photo_is_old(name))
  );

drop policy if exists "admin and seller delete old listing photos" on storage.objects;
create policy "admin and seller delete old listing photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'listing-photos'
    and ((select public.is_super_admin()) or public.my_listing_photo_is_old(name))
  );

-- ------------------------------------------------------------
-- PART 10 · Who may call which function
-- ------------------------------------------------------------

revoke execute on function public.listing_line(text)   from public, anon, authenticated;
revoke execute on function public.listing_text(text)   from public, anon, authenticated;
revoke execute on function public.listing_paths(jsonb) from public, anon, authenticated;

revoke execute on function public.submit_member_listing(uuid, jsonb) from public, anon;
grant  execute on function public.submit_member_listing(uuid, jsonb) to authenticated;
revoke execute on function public.close_my_listing(uuid, text) from public, anon;
grant  execute on function public.close_my_listing(uuid, text) to authenticated;
revoke execute on function public.review_member_listing(uuid, int, text, text, jsonb, text[]) from public, anon;
grant  execute on function public.review_member_listing(uuid, int, text, text, jsonb, text[]) to authenticated;
revoke execute on function public.listing_contact(uuid) from public, anon;
grant  execute on function public.listing_contact(uuid) to authenticated;
revoke execute on function public.claim_listing_event(bigint) from public, anon;
grant  execute on function public.claim_listing_event(bigint) to authenticated;

revoke execute on function public.my_listing_uploads_today() from public, anon;
grant  execute on function public.my_listing_uploads_today() to authenticated;
revoke execute on function public.my_listing_file_in_use(text) from public, anon;
grant  execute on function public.my_listing_file_in_use(text) to authenticated;
revoke execute on function public.my_listing_photo_is_old(text) from public, anon;
grant  execute on function public.my_listing_photo_is_old(text) to authenticated;

commit;

-- Tell the API about the new tables and functions straight away.
notify pgrst, 'reload schema';

-- ============================================================
-- Check it landed (run after — should return 4, 2 and 5):
--
--   select count(*) from information_schema.tables
--    where table_schema = 'public' and table_name like 'member_listing%';
--   select count(*) from storage.buckets where id like 'listing-%';
--   select count(*) from pg_proc
--    where proname in ('submit_member_listing', 'close_my_listing',
--                      'review_member_listing', 'listing_contact',
--                      'claim_listing_event');
--
-- Uploaded files that no listing uses (abandoned forms), to clear now and
-- then from Storage → listing-uploads:
--
--   select o.name, o.created_at from storage.objects o
--    where o.bucket_id = 'listing-uploads'
--      and o.created_at < now() - interval '7 days'
--      and not exists (
--        select 1 from public.member_listing_private d
--         where o.name = any(d.upload_photos) or o.name = any(d.proof_files));
-- ============================================================
