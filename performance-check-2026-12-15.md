# Performance check — MR.RIDER, member listings — 2026-12-15

Build: production (`next start`) on this Mac, local Supabase, 12 listings with real photographs.
Lab: Lighthouse 12.8 mobile (slow 4G, 4× CPU). Not yet measured on the live site.

| Page | Score | LCP | TBT | CLS | JS on load | Biggest image |
|------|-------|-----|-----|-----|------------|---------------|
| /daily-listings | 87 | 4.0 s | 0 ms | 0 | 310 kB | 29 kB |
| /daily-listings/[id] | 84 | 4.5 s | 0 ms | 0 | 305 kB | 18 kB |
| /sell | 98 | 2.3 s | 0 ms | 0 | 299 kB | 14 kB |
| /my-listings | 91 | 3.4 s | 0 ms | 0 | 295 kB | 14 kB |
| /clearance (existing, to compare) | 84 | 4.5 s | 0 ms | 0.045 | 297 kB | 15 kB |

| # | Item | Result | Evidence |
|----|------|--------|----------|
| 1 | Skeletons | Pass | Form, rows and item page; `/sell` shift 0.097 → 0 |
| 2 | Server / static | Pass | `/sell`, `/my-listings` static; listings cached 60 s and refreshed on every approval, sale or take-down |
| 3–4 | Images | Pass | `next/image` with `sizes` on public pages. Phone photos shrink from 12 MP to about 70–400 kB before upload. Private files use signed links, which the optimiser cannot read |
| 5–6 | Fonts, third party | Pass | Nothing added |
| 7–8 | JavaScript, packages | Known issue | No package added. The shared site code is about 295 kB before any page (budget 200 kB) |
| 10, 12 | Requests | Pass | Independent reads run together; buttons off while working |
| 14 | Paging | Pass | 12 cards, 20 own listings, 10 in the admin, each with "Show more" |
| 17–19 | Queries | Pass | No query per row; named columns; every foreign key and sort indexed; `(select auth.uid())` in policies |
| 22–23 | Side work, time limits | Pass | Email goes out after the step is saved. Added an 8 s limit to the mail service for the whole site |
| 25, 27 | Files | Pass | Approved photos from Supabase's CDN, cached for a year under a new name each time |
| 30 | Polling | Pass | None added |
| 9, 11, 13, 15, 16, 20, 21, 24, 26, 28, 29, 31–33 | Others | N/A or unchanged | No animation, search, AI, pool or hosting change in this work |
| 34–35 | Monitoring | Open | The site has none. A choice for the owner |
| 36 | Real phone | Open | Lab only so far |

Open items:

- LCP above 2.5 s on the photo pages comes from the opening animation and the shared JavaScript, the same as every existing page. Changing either affects how the site looks, so it waits for the owner's word.
- Measure the live pages after launch on 17 December.
