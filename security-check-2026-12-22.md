# Security check — MR.RIDER, cards for shared product links — 2026-12-22

Scope: `/shop/[id]` metadata and its answer to chat apps, the new public photo route `/shop/[id]/share.jpg`, `robots.txt`, `src/lib/linkPreview.ts`. No migration, no new secret, no change to login or to who may open a product page. `sharp` (image conversion, already installed with Next.js) is now listed in `package.json`.

What changed: a product link shared in a chat now shows that product's name, brand, type and first photo. It used to show "Members only". The page itself still opens only for approved riders.

Now public on purpose, for anyone with the link: name, brand, type, first photo. The open grids already show all four. Description, sizes, stock and the other photos stay behind the approval check.

Environment tested: a production build of this code in a separate folder, against a stand-in for Supabase on this machine. No Supabase, live or local, was used.

| # | Check | Result | Evidence |
|----|-------|--------|----------|
| 2 | Changing an ID | Pass | Every id gives the same four public facts; an unknown id gives no card and a 404 photo |
| 3 | Secrets in the browser | Pass | `check-client-bundle` clean. The new code runs on the server only |
| 5 | Bad input | Pass | The id is only ever a bound filter value. `?v=` is compared, never used |
| 7 | Doing it 100 times | Pass | Only a photo's own address converts it, and the CDN is told to keep the result. 20 made-up `?v=` values caused no photo work. Photos over 5 MB or 50 megapixels are refused |
| 11 | XSS | Pass | A product name with `<`, `&` and quotes comes out escaped in every tag |
| 12 | Uploads | Pass | Photos are re-encoded to JPEG, which drops anything hidden in the file |
| 16 | SSRF | Pass | The server fetches photos from this project's own public storage only, follows no redirects and gives up after 5 seconds. A photo on another site is linked, not fetched |
| 19 | API without logging in | Pass | The photo route is on the public list on purpose (see above) |
| 20 | Skipping the login | Pass | No cookie, a junk cookie and an unapproved account are still sent to `/account`. Calling yourself WhatsApp gets the card and a "Members only" note, with no description, sizes or stock |
| 22 | Stolen login | Pass | An approved rider's page is still `private, no-store`. The photo route never reads the sign-in cookie |

Checks not listed do not apply: no payments, roles, webhooks, AI, CORS, tables or storage rules changed.

Baseline: `npm audit --omit=dev`: 0. Typecheck clean. Lint: the same 8 findings as before. Performance scan: no new hits. Card photos came out at 18 to 28 KB with simple test drawings; real photos will be heavier.

Known limits, accepted for now:

- Not yet seen on the live site. After the deploy, open one product's `share.jpg` and send one link in WhatsApp. If the image library is missing on the host, the card falls back to the original WebP photo and the function log says `[share]`.
- A garbled address such as `/shop/%E0%A4%A` answers 500. This comes from Next.js and is the same on `/daily-listings/…`; it reveals nothing.

Blocking fails open: none.
