# Security check — MR.RIDER, account approval gate — 2026-12-18

Scope: migration 33, the sign-in and sign-up flow (`/account`, `useSession`, `accountAccess`), `/admin` → Accounts (Approve, Reject, Reset, Remove). No new page, API route, bucket or secret. The rest of the site was checked on 15 Dec 2026 and is unchanged.

What changed: creating an account used to sign the person in at once, and the club's Approve button only decided who could sell. Now an account can do nothing until the club approves it, and the club can remove an account for good.

Environment tested: a throwaway plain Postgres 16 (local socket only, no network port), built from this project's migrations 01–33 with stand-ins for Supabase's `auth` and `storage` schemas. Accounts: admin, a second admin, approved, pending, paid, rejected, one to be removed, and a logged-out visitor. 63 scripted database checks, 22 unit checks of the website's approval logic with a stand-in client, typecheck, lint and a production build. **Not tested:** the live database, the local Supabase (Docker), and a walk through the pages in a browser. Those need the owner's yes to access Supabase.

| # | Check | Result | Evidence |
|----|-------|--------|----------|
| 1 | Admin pages and APIs | Pass | `admin_remove_account` refuses a visitor, a pending account and an approved rider (42501). Admin rights still come from `profiles.is_admin`, read in the database |
| 2 | Changing an ID | Pass | An approved rider still reads only their own inquiry and cannot open one in another person's name. The new rules are added on top of the old ones (restrictive policies), so nothing got wider |
| 3 | Secrets in the browser | Pass | `check-client-bundle` clean on the final build; no new environment variable is read |
| 4 | Editing the price | N/A | Not touched |
| 5 | Bad input | Pass | The only new input is the account id given to `admin_remove_account`: typed `uuid`, null refused, own account refused, another admin refused |
| 6 | Faked payment | N/A | No payments |
| 7 | Doing it 100 times | Pass | Removing an account twice is harmless. Existing daily limits on inquiries, listings and number look-ups are unchanged |
| 8 | Making yourself admin | Pass | A pending account cannot set its own `status` (no update policy; row still `pending` after the attempt). Sign-up never sets `status` or `is_admin` from the browser |
| 9 | Brute force | N/A | Supabase Auth's limits apply; no change to passwords or codes |
| 10 | Prompt injection | N/A | No AI |
| 11 | XSS | Pass | No new `dangerouslySetInnerHTML`; names in the Remove question go through `window.confirm` as text |
| 12 | Uploads | Pass | Pending, paid and rejected accounts can no longer upload to or read `listing-uploads` or `inquiry-files`; an approved account still can. Other buckets untouched |
| 13 | Secrets in Git | Pass | `.env` is ignored; nothing secret added |
| 14 | Injection and RLS | Pass | No table added. New policies: restrictive, approved accounts only, on `inquiries`, `inquiry_messages` and the two private buckets. All values are bound parameters; functions set `search_path` |
| 15 | CSRF | N/A | No cookie login (bearer token), no new route |
| 16 | SSRF | N/A | Nothing fetches a link for a user |
| 17 | CORS | N/A | No route or header changed |
| 18 | Running code on the server | Pass | No `eval`, no shell, no dynamic SQL in migration 33 |
| 19 | API without logging in | Pass | A visitor cannot open an inquiry, read a seller's number or call `admin_remove_account`. Public pages (shop, published listings) still read as before |
| 20 | Skipping the login | Pass | This is the change. Pending, paid, rejected and removed accounts are refused by the database for inquiries, messages, private files, listing changes and sellers' numbers, including a removed account whose sign-in has not run out. The website signs them straight back out and shows "waiting for approval". Before the migration the same tests show the hole |
| 21 | Staff to admin | Pass | An approved rider cannot remove accounts or change anyone's status. The admin cannot remove themself or another admin |
| 22 | Stolen login | Pass | Removing an account deletes its login and sessions. A rejected or reset account is refused by the database at once and signed out in the browser on its next page load (within five minutes on an open page) |
| 23 | Fake webhook | N/A | No webhooks |
| 24 | Open storage | Pass | No bucket added or made public; the two private buckets are now also closed to unapproved accounts |
| 25 | AI agent | N/A | No AI |

Baseline: `npm audit --omit=dev`: 0. Typecheck clean. Lint: the same 8 findings as before this change, none new. The new lookup reads two columns by primary key with an 8-second limit, once per page for each signed-in rider and again after five minutes; no polling.

Known limits, accepted for now:

- Removing an account leaves the files it uploaded in Storage (`listing-uploads`, and its published photos in `listing-photos`). Same limit as on 15 Dec.
- A rider is not emailed when the club approves them, and the club is not emailed about a new account. New accounts show as a count on the Accounts tab.
- `admin_remove_account` deletes from `auth.users` inside the database. This is the usual Supabase pattern but could only be tested against a stand-in `auth.users` here.

To fix, owner's decision (carried over from 15 Dec):

- **Email addresses are not confirmed at sign-up** (Supabase → Authentication → "Confirm email" is off), so anyone can ask for an account with someone else's email. The Accounts tab's "Same email as your member" line is a hint, not proof: approve only people the club recognises. Turn confirmation on once Supabase sends its mail through Resend.

Blocking fails open: none.
