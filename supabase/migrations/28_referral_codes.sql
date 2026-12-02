-- ============================================================
-- MR.RIDER · Migration 28 · REFERRAL CODES + SECURITY HARDENING
--
-- Referral codes (client request):
--   The /apply form and the website's Create account form get an
--   optional "Referral code" box, so the club can see which member
--   brought each person in.
--     1. membership_applications.referral_code — shown on the card in
--        /admin → Applications.
--     2. clients.referral_code — carried across on approval, shown and
--        searchable in /admin → Clients.
--     3. profiles.referral_code — from account sign-up, shown in
--        /admin → Accounts.
--
-- Security hardening (from a full audit before go-live):
--     4. Sign-up: no account is ever made admin because of its email
--        address any more, and the name a rider signs up with is
--        cleaned and capped. The existing admin account keeps its
--        rights — nothing about it changes.
--     5. Applications and contact messages: a visitor can no longer set
--        an application's status or date, and every free-text field has
--        a length limit.
--     6. Inquiries: a thread can only be opened on a real product, its
--        bookkeeping (counts, read markers, dates) is set by the database
--        and not by the browser, attachments must belong to the thread,
--        and there are sensible rate limits. The rider's automatic
--        acknowledgement email is claimed once per thread.
--     7. Storage: applicant photo uploads are limited in name, type and
--        rate; nobody but the admin can list the product image bucket;
--        a thread holds at most 50 files.
--     8. Helper functions only the admin or the database itself uses can
--        no longer be called by anonymous visitors.
--
-- Depends on: 08 (is_super_admin), 11 + 20 (applications, clients),
-- 06 (contact_messages), 13 (product-images), 14 (inquiries),
-- 27 (category helpers).
-- Idempotent: safe to run more than once. Deletes nothing. New length
-- limits apply to new rows only (NOT VALID), so no existing row can
-- make this migration fail.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- PART 1 · The column, on applications and on clients
-- ------------------------------------------------------------

alter table public.membership_applications
  add column if not exists referral_code text not null default '';

alter table public.clients
  add column if not exists referral_code text not null default '';

comment on column public.membership_applications.referral_code is
  'Optional code from the member who referred the applicant, as typed on /apply. Empty when none was given.';
comment on column public.clients.referral_code is
  'Copied from the application on approval (approve_application).';

-- At most 60 characters, and nothing that is a control character or
-- could be read as markup. The form checks the same; this is the check
-- that holds for anything posted straight at the API.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.membership_applications'::regclass
      and conname = 'membership_applications_referral_code_ok'
  ) then
    alter table public.membership_applications
      add constraint membership_applications_referral_code_ok
      check (char_length(referral_code) <= 60 and referral_code !~ '[[:cntrl:]<>]');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.clients'::regclass
      and conname = 'clients_referral_code_ok'
  ) then
    alter table public.clients
      add constraint clients_referral_code_ok
      check (char_length(referral_code) <= 60 and referral_code !~ '[[:cntrl:]<>]');
  end if;
end $$;

-- ------------------------------------------------------------
-- PART 2 · Approval carries the code across
--
-- Same body as migration 20, plus referral_code. Still the only way an
-- application becomes a client, and still admin-only.
-- ------------------------------------------------------------

create or replace function public.approve_application(app_id bigint)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app    public.membership_applications;
  v_client uuid;
begin
  if not public.is_super_admin() then
    raise exception 'only the club admin can approve applications';
  end if;

  select * into v_app from public.membership_applications where id = app_id;
  if not found then
    raise exception 'application % not found', app_id;
  end if;

  select id into v_client from public.clients where application_id = app_id;
  if v_client is null then
    insert into public.clients (
      application_id, name, email, phone, interest, reason,
      address_line1, address_line2, city, state, postal_code, country,
      photo_path, referral_code
    )
    values (
      v_app.id, v_app.name, v_app.email, v_app.phone, v_app.interest, v_app.reason,
      v_app.address_line1, v_app.address_line2, v_app.city, v_app.state,
      v_app.postal_code, v_app.country, v_app.photo_path, v_app.referral_code
    )
    returning id into v_client;
  else
    -- Approved before this migration: fill the code in if it was missing.
    update public.clients
       set referral_code = v_app.referral_code
     where id = v_client and referral_code = '' and v_app.referral_code <> '';
  end if;

  update public.membership_applications
  set status = 'approved'
  where id = app_id;

  return v_client;
end;
$$;

-- ------------------------------------------------------------
-- PART 3 · Account sign-ups
--
-- The Create account form on the website also takes an optional
-- referral code. It travels as sign-up metadata, which the rider
-- controls, so it is cleaned again here — control characters and angle
-- brackets dropped, 60 characters at most — before it reaches the
-- profile the admin sees in /admin → Accounts.
--
-- handle_new_user() itself is below, in PART 4.
-- ------------------------------------------------------------

alter table public.profiles
  add column if not exists referral_code text not null default '';

comment on column public.profiles.referral_code is
  'Optional referral code typed at account sign-up. Shown in /admin → Accounts.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_referral_code_ok'
  ) then
    alter table public.profiles
      add constraint profiles_referral_code_ok
      check (char_length(referral_code) <= 60 and referral_code !~ '[[:cntrl:]<>]');
  end if;
end $$;

-- PART 4 · Sign-up hardening, in the same function.
--
-- Until now a sign-up as admin@mrrider.lk was made admin automatically.
-- With email confirmation off, that meant whoever registered that
-- address first — for example if the admin account were ever deleted —
-- would own the back office. Admin rights now only ever come from
-- profiles.is_admin, set by hand. The current admin already has it.
--
-- To make another account admin in future, run in the SQL Editor:
--   update public.profiles set is_admin = true where email = '<their email>';
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, is_admin, referral_code)
  values (
    new.id,
    -- The name goes into emails the club sends, so control characters and
    -- angle brackets are dropped and it is capped at 80 characters.
    left(btrim(regexp_replace(
      coalesce(new.raw_user_meta_data ->> 'full_name', ''),
      '[[:cntrl:]<>]', ' ', 'g')), 80),
    coalesce(new.email, ''),
    false,
    left(btrim(regexp_replace(
      coalesce(new.raw_user_meta_data ->> 'referral_code', ''),
      '[[:cntrl:]<>]', '', 'g')), 60)
  );
  return new;
end;
$$;

-- ------------------------------------------------------------
-- PART 5 · Applications and contact messages
--
-- Anyone may apply or send a message (that is the point), but only the
-- admin decides an application's status, and the date is the database's.
-- ------------------------------------------------------------

create or replace function public.application_insert_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.status := 'new';
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists application_insert_guard on public.membership_applications;
create trigger application_insert_guard
  before insert on public.membership_applications
  for each row execute function public.application_insert_guard();

create or replace function public.contact_insert_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists contact_insert_guard on public.contact_messages;
create trigger contact_insert_guard
  before insert on public.contact_messages
  for each row execute function public.contact_insert_guard();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.membership_applications'::regclass
      and conname = 'membership_applications_field_lengths'
  ) then
    alter table public.membership_applications
      add constraint membership_applications_field_lengths check (
        char_length(email) <= 254
        and char_length(interest) <= 100
        and char_length(reason) <= 200
        and char_length(address_line1) <= 200
        and char_length(address_line2) <= 200
        and char_length(city) <= 120
        and char_length(state) <= 120
        and char_length(postal_code) <= 32
        and photo_path ~ '^[A-Za-z0-9._-]{0,120}$'
      ) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.contact_messages'::regclass
      and conname = 'contact_messages_field_lengths'
  ) then
    alter table public.contact_messages
      add constraint contact_messages_field_lengths check (
        char_length(topic) <= 100 and char_length(email) <= 254
      ) not valid;
  end if;
end $$;

-- ------------------------------------------------------------
-- PART 6 · Inquiries
-- ------------------------------------------------------------

-- A new thread: on a product that exists (so its name, picture and the
-- email subject all come from the catalogue), at most 10 a day per
-- rider, and every bookkeeping column starts where the database says.
create or replace function public.inquiry_insert_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if not exists (select 1 from public.products p where p.id = new.product_id) then
    raise exception 'That product is no longer in the shop.';
  end if;

  if (select count(*) from public.inquiries i
       where i.user_id = new.user_id
         and i.created_at > now() - interval '1 day') >= 10 then
    raise exception 'You have opened 10 inquiries today. Please carry on in an existing one, or try again tomorrow.';
  end if;

  new.status           := 'open';
  new.created_at       := now();
  new.last_message_at  := now();
  new.last_sender_role := 'member';
  new.message_count    := 0;
  new.admin_read_at    := null;
  new.member_read_at   := null;
  return new;
end;
$$;

drop trigger if exists inquiry_insert_guard on public.inquiries;
create trigger inquiry_insert_guard
  before insert on public.inquiries
  for each row execute function public.inquiry_insert_guard();

-- A new message: the time is the database's, it has not been emailed
-- yet, its files were uploaded to this thread, and a rider can send at
-- most 5 a minute.
create or replace function public.inquiry_message_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  new.created_at  := now();
  new.notified_at := null;

  if jsonb_typeof(new.attachments) = 'array' and (
       jsonb_array_length(new.attachments) > 5
       or exists (
         select 1 from jsonb_array_elements(new.attachments) a
         where coalesce(a ->> 'path', '') not like new.inquiry_id::text || '/%'
            or a ->> 'path' like '%..%'
       )
     ) then
    raise exception 'Attachments must be files uploaded to this conversation (5 at most).';
  end if;

  if new.sender_role = 'member' and (
       select count(*) from public.inquiry_messages m
       where m.sender_id = new.sender_id
         and m.created_at > now() - interval '1 minute'
     ) >= 5 then
    raise exception 'Too many messages in a minute. Please wait a moment and try again.';
  end if;

  return new;
end;
$$;

drop trigger if exists inquiry_message_guard on public.inquiry_messages;
create trigger inquiry_message_guard
  before insert on public.inquiry_messages
  for each row execute function public.inquiry_message_guard();

-- The rider's automatic "we got your inquiry" email: claimed once per
-- thread, by the rider who opened it, within 10 minutes of opening.
alter table public.inquiries
  add column if not exists ack_sent_at timestamptz;

comment on column public.inquiries.ack_sent_at is
  'When the automatic acknowledgement was sent to the rider. Claimed once by claim_inquiry_ack().';

create or replace function public.claim_inquiry_ack(p_inquiry uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claimed uuid;
begin
  update public.inquiries
     set ack_sent_at = now()
   where id = p_inquiry
     and user_id = (select auth.uid())
     and ack_sent_at is null
     and created_at > now() - interval '10 minutes'
  returning id into v_claimed;
  return v_claimed is not null;
end;
$$;

-- ------------------------------------------------------------
-- PART 7 · Storage
-- ------------------------------------------------------------

-- Counts used inside storage policies, which run as the visitor and so
-- cannot see the objects they need to count.
create or replace function public.applicant_photo_uploads_last_hour()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*) from storage.objects
  where bucket_id = 'applicant-photos'
    and created_at > now() - interval '1 hour';
$$;

create or replace function public.inquiry_file_count(p_folder text)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*) from storage.objects
  where bucket_id = 'inquiry-files'
    and split_part(name, '/', 1) = p_folder;
$$;

-- The form always uploads one downscaled JPEG named <random id>.jpg.
update storage.buckets
   set allowed_mime_types = array['image/jpeg']
 where id = 'applicant-photos';

do $$
begin
  if to_regprocedure('public.is_super_admin()') is null then
    raise notice 'public.is_super_admin() not found — skipping storage policies (run 08_superadmin.sql, then re-run this file).';
    return;
  end if;

  -- Applicant photos: a random-id .jpg only, and at most 30 an hour
  -- across the whole site (a club gets a handful of applications a day).
  execute 'drop policy if exists "applicants upload a photo" on storage.objects';
  execute $p$
    create policy "applicants upload a photo" on storage.objects
      for insert to anon, authenticated
      with check (
        bucket_id = 'applicant-photos'
        and name ~ '^[A-Za-z0-9-]{8,64}\.jpg$'
        and public.applicant_photo_uploads_last_hour() < 30
      )
  $p$;

  -- Product images: the public URLs need no policy at all. Listing the
  -- bucket is for the admin only.
  execute 'drop policy if exists "public read product images" on storage.objects';
  execute 'drop policy if exists "admins read product images" on storage.objects';
  execute $p$
    create policy "admins read product images" on storage.objects
      for select to authenticated
      using (bucket_id = 'product-images' and public.is_super_admin())
  $p$;

  -- Inquiry files: as before, plus at most 50 files in one thread.
  execute 'drop policy if exists "participants upload inquiry files" on storage.objects';
  execute $p$
    create policy "participants upload inquiry files" on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'inquiry-files'
        and (
          public.is_super_admin()
          or (
            exists (
              select 1 from public.inquiries i
              where i.id::text = split_part(name, '/', 1)
                and i.user_id = (select auth.uid())
            )
            and public.inquiry_file_count(split_part(name, '/', 1)) < 50
          )
        )
      )
  $p$;
end $$;

-- ------------------------------------------------------------
-- PART 8 · Who may call which function
--
-- Postgres lets everyone (PUBLIC) execute a new function by default.
-- These are for signed-in users only, or for the database itself.
-- ------------------------------------------------------------

revoke execute on function public.approve_application(bigint) from public, anon;
grant  execute on function public.approve_application(bigint) to authenticated;

revoke execute on function public.claim_inquiry_ack(uuid) from public, anon;
grant  execute on function public.claim_inquiry_ack(uuid) to authenticated;

revoke execute on function public.claim_message_notification(bigint) from public, anon;
grant  execute on function public.claim_message_notification(bigint) to authenticated;

revoke execute on function public.mark_inquiry_read(uuid) from public, anon;
grant  execute on function public.mark_inquiry_read(uuid) to authenticated;

-- Only ever called inside triggers and policies, which run as their owner.
revoke execute on function public.category_type_slug(text, text, text[]) from public, anon, authenticated;
revoke execute on function public.mr_slugify(text) from public, anon, authenticated;

-- These two are called from storage policies, which run as the visitor,
-- so the visitor needs them. They only return a count.
revoke execute on function public.applicant_photo_uploads_last_hour() from public;
grant  execute on function public.applicant_photo_uploads_last_hour() to anon, authenticated;
revoke execute on function public.inquiry_file_count(text) from public, anon;
grant  execute on function public.inquiry_file_count(text) to authenticated;

alter function public.mr_slugify(text) set search_path = pg_catalog, public;

commit;

-- ============================================================
-- Check it landed (run after — 3 rows, then 4 rows):
--
--   select table_name from information_schema.columns
--    where column_name = 'referral_code'
--      and table_name in ('membership_applications', 'clients', 'profiles');
--
--   select tgname from pg_trigger
--    where tgname in ('application_insert_guard', 'contact_insert_guard',
--                     'inquiry_insert_guard', 'inquiry_message_guard');
-- ============================================================
