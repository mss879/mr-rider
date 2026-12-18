-- ============================================================
-- MR.RIDER · Migration 33 · NOBODY IN WITHOUT THE CLUB'S APPROVAL
--
-- The club's rule: creating an account only asks to come in. The
-- account does nothing until the club presses Approve on it in
-- /admin → Accounts (profiles.status = 'active'). Reject, Reset or
-- Remove takes that away again, at once.
--
-- The website already turns an unapproved account away at sign-in.
-- This file is the real lock: the database itself refuses an
-- unapproved account, whatever page or program it comes from.
--
--   1. is_approved()            the one question every rule below asks
--   2. Inquiries and messages   approved accounts only
--   3. Private files            approved accounts only
--   4. Member listings          approved accounts only (list, change,
--                               withdraw, see a seller's number)
--   5. admin_remove_account()   the club deletes an account for good
--
-- Not touched: the public pages (shop, daily listings), /apply, and
-- everything the admin does.
--
-- Depends on: 07 + 08 (profiles, is_super_admin), 14 (inquiries),
--             30 (member listings). Includes what 31 does, so 31 does
--             not have to be run first.
-- Idempotent. Run it again and nothing changes.
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('public.is_super_admin()') is null then
    raise exception 'Run 08_superadmin.sql first (public.is_super_admin() is missing).';
  end if;
  if to_regclass('public.inquiries') is null or to_regclass('public.inquiry_messages') is null then
    raise exception 'Run 14_product_inquiries.sql first (public.inquiries is missing).';
  end if;
  if to_regclass('public.member_listings') is null then
    raise exception 'Run 30_member_listings.sql first (public.member_listings is missing).';
  end if;
end $$;

-- ------------------------------------------------------------
-- PART 1 · Is this account approved?
--
-- True for an account the club approved, and for the admin. False for
-- pending, paid, rejected, a removed account whose sign-in has not run
-- out yet, and anyone not signed in.
-- ------------------------------------------------------------

create or replace function public.is_approved()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    (select p.status = 'active' or p.is_admin
       from public.profiles p
      where p.id = (select auth.uid())),
    false
  );
$$;

revoke execute on function public.is_approved() from public, anon;
grant  execute on function public.is_approved() to authenticated;

-- ------------------------------------------------------------
-- PART 2 · Inquiries and their messages
--
-- Restrictive policies sit on top of the existing ones: a row must pass
-- the old rule (it is yours, or you are the admin) AND this one. So an
-- unapproved account cannot open an inquiry, write a message or read a
-- thread.
-- ------------------------------------------------------------

drop policy if exists "approved accounts only" on public.inquiries;
create policy "approved accounts only" on public.inquiries
  as restrictive
  for all to authenticated
  using ((select public.is_approved()))
  with check ((select public.is_approved()));

drop policy if exists "approved accounts only" on public.inquiry_messages;
create policy "approved accounts only" on public.inquiry_messages
  as restrictive
  for all to authenticated
  using ((select public.is_approved()))
  with check ((select public.is_approved()));

-- ------------------------------------------------------------
-- PART 3 · Private files (inquiry attachments, listing photos and proof
-- before the club publishes them)
--
-- Other buckets are left exactly as they were.
-- ------------------------------------------------------------

drop policy if exists "approved accounts only for private files" on storage.objects;
create policy "approved accounts only for private files" on storage.objects
  as restrictive
  for all to authenticated
  using (
    bucket_id not in ('inquiry-files', 'listing-uploads')
    or (select public.is_approved())
  )
  with check (
    bucket_id not in ('inquiry-files', 'listing-uploads')
    or (select public.is_approved())
  );

-- ------------------------------------------------------------
-- PART 4 · Member listings
-- ------------------------------------------------------------

-- A rider acting on their own listing (sending it in, changing it,
-- withdrawing it, marking it sold) must be approved. The club's own
-- review of someone else's listing passes straight through.
create or replace function public.member_listing_approval_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) = new.seller_id and not public.is_approved() then
    raise exception 'Your account is waiting for the club''s approval.';
  end if;
  return new;
end;
$$;

revoke execute on function public.member_listing_approval_guard() from public, anon, authenticated;

drop trigger if exists member_listing_approval_guard on public.member_listings;
create trigger member_listing_approval_guard
  before insert or update on public.member_listings
  for each row execute function public.member_listing_approval_guard();

-- A seller's phone number: approved accounts only. The same function as
-- migration 30 with one check added.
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
  if not public.is_approved() then
    raise exception 'Your account is waiting for the club''s approval.';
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

revoke execute on function public.listing_contact(uuid) from public, anon;
grant  execute on function public.listing_contact(uuid) to authenticated;

-- "Anyone with an account" no longer means anything different: only an
-- approved account can sign in at all. The setting becomes "approved
-- members" (what migration 31 does), unless the club closed selling.
alter table public.site_settings
  alter column listings_access set default 'members';

update public.site_settings
   set listings_access = 'members'
 where id = 1 and listings_access = 'accounts';

comment on column public.site_settings.listings_access is
  'Who may submit items for sale: members = accounts the club approved (the rule), closed = nobody. accounts is the old name for members. Edited in /admin → Member Listings.';

-- ------------------------------------------------------------
-- PART 5 · The club removes an account
--
-- /admin → Accounts → Remove. Deletes the login, and with it the
-- profile, the person's inquiries and their listings, and signs them
-- out everywhere. It cannot be undone; the person would have to ask for
-- a new account. Files they uploaded stay in Storage (see migration 30).
--
-- Only the admin can call it, never on themselves and never on another
-- admin.
-- ------------------------------------------------------------

create or replace function public.admin_remove_account(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only the club admin can remove accounts.' using errcode = '42501';
  end if;
  if p_user is null then
    raise exception 'No account was given.';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'You cannot remove your own account.';
  end if;
  if exists (select 1 from public.profiles where id = p_user and is_admin) then
    raise exception 'An admin account cannot be removed here.';
  end if;

  delete from auth.users where id = p_user;
  -- A profile left behind without a login.
  delete from public.profiles where id = p_user;
end;
$$;

revoke execute on function public.admin_remove_account(uuid) from public, anon;
grant  execute on function public.admin_remove_account(uuid) to authenticated;

commit;

-- Check it landed.
--   Who is waiting, approved or rejected:
--     select status, count(*) from public.profiles group by status order by status;
--   Should return: members (or closed)
--     select listings_access from public.site_settings where id = 1;
