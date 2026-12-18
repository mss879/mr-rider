# Security check — MR.RIDER, member listings — 2026-12-15

Scope: migration 30, `/sell`, `/my-listings`, `/daily-listings/[id]`, `/admin` → Member Listings, `/api/listings/notify`, the two new storage buckets. The rest of the site was audited before migration 28.

Environment tested: local production build against a **local** Supabase (Docker) with migrations 01–30 (bulk catalogue files 17 and 23 skipped). The live database was never touched. Accounts: seller, buyer, admin, one rejected account, and a logged-out visitor. 114 scripted checks, plus a walk through the whole journey in the browser.

| # | Check | Result | Evidence |
|----|-------|--------|----------|
| 1 | Admin pages and APIs | Pass | `review_member_listing` refuses a visitor, a seller and another rider (42501). The admin rights come from `profiles`, read in the database |
| 2 | Changing an ID | Pass | A rider cannot read, edit, withdraw or publish another rider's listing, nor download, sign or list their files |
| 3 | Secrets in the browser | Pass | No secret patterns in `.next/static`; `check-client-bundle` clean |
| 4 | Editing the price | N/A | The seller sets their own price. Nothing is paid on the site. A changed price goes back for approval |
| 5 | Bad input | Pass | 28 bad submissions refused with a clear message: negative, zero, `1e9`, text, null and array prices, 100 KB text, markup in the phone number, made-up file paths, outside URLs. Extra fields (`status`, `seller_id`, `revision`) are ignored |
| 6 | Faked payment | N/A | No payments |
| 7 | Doing it 100 times | Pass | 30 submissions at once stop at 15; 40 number look-ups at once stop at 30; 20 simultaneous email claims, one wins |
| 8 | Making yourself admin | Pass | No direct writes to any new table, not even for the admin. `profiles.is_admin` still cannot be changed by its owner |
| 9 | Brute force | N/A | No login change. Supabase Auth limits apply |
| 10 | Prompt injection | N/A | No AI |
| 11 | XSS | Pass | `<img onerror>` and `<b>` in a title show as plain text on the card, the page, the admin and in emails. No new `dangerouslySetInnerHTML` |
| 12 | Uploads | Pass | HTML, SVG, wrong type, 6 MB, path traversal and other people's folders refused. A public photo is always a redrawn copy made on approval, so only real picture data is ever published. Receipts stay private; PDFs open as downloads |
| 13 | Secrets in Git | Pass | `.env*` ignored, nothing added |
| 14 | Injection and RLS | Pass | RLS on all 4 new tables; Supabase's security advisor and `db lint` have no findings on them. All values are bound parameters |
| 15 | Baseline | Pass | `npm audit --omit=dev`: 0. Existing CSP and headers cover the new pages. Email needs a signed-in session and sends once per event. Time limits on outside calls |

Privacy: phone, email, serial number and proof never appear in page source. The number is given to signed-in riders only, one listing at a time, and look-ups are recorded. Sellers agree to this each time they send an item. Deleting an account deletes its listings and phone number.

Known limits, accepted for now:

- The "photo" a seller uploads is checked by redrawing it in the admin's browser on approval, not by a server. Until then it is private and only the club opens it.
- Files from abandoned forms stay in the private bucket. The query at the end of migration 30 lists them.
- Deleting an account leaves its uploaded files behind; remove its folder in Storage → `listing-uploads`.

Added later the same day, migration 31:

- Only accounts the club approved (Accounts → Approve) may sell; then each item needs its own approval. Tested step by step: an unapproved account is refused, an approved member cannot publish or switch on their own item, and a changed item leaves the site until approved again. Full suite: 114 of 114.
- The admin sign-in page no longer shows the admin's email address or the setup note.

To fix, owner's decision:

- **Email addresses are not confirmed at sign-up** (Supabase → Authentication → "Confirm email" is off), so anyone can sign up with someone else's email. Because of this the site never treats a matching email as proof of membership. Turn confirmation on once Supabase sends its mail through Resend, because its built-in mail is limited to a few an hour.

Blocking fails open: none.
