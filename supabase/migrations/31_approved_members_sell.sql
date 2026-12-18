-- ============================================================
-- MR.RIDER · Migration 31 · ONLY APPROVED MEMBERS SELL
--
-- The club's rule: an approved member lists an item, the club approves
-- the item, and only then does it go live. Migration 30 started with
-- "anyone with an account"; this sets it to approved members.
--
-- "Approved" means the club pressed Approve on that person's account in
-- /admin → Accounts (profiles.status = 'active'). It is never worked out
-- from an email address: anyone can sign up with any email, so only the
-- club's own decision counts.
--
-- The club can still change it in /admin → Member Listings → Who can sell
-- items. Items already sent in or live are not touched.
--
-- Depends on: 30 (site_settings.listings_access).
-- Idempotent. Running it again puts the rule back to approved members,
-- except when the club has closed selling altogether.
-- ============================================================

begin;

alter table public.site_settings
  alter column listings_access set default 'members';

update public.site_settings
   set listings_access = 'members'
 where id = 1 and listings_access = 'accounts';

comment on column public.site_settings.listings_access is
  'Who may submit items for sale: members = accounts the club approved (the rule), accounts = anyone signed in, closed = nobody. Edited in /admin → Member Listings.';

commit;

-- Check it landed (should return: members):
--   select listings_access from public.site_settings where id = 1;
