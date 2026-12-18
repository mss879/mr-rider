/* Server-only half of the members' door: is the person asking for this page
   signed in to an account the club has approved?

   The floor (the grids) is open to anyone. A product's own page is not: it
   opens only for an approved rider. The browser hands over the rider's
   Supabase sign-in token in a cookie (src/lib/memberPass.ts), and this file
   asks the database whether that token belongs to an approved account
   (public.is_approved(), migration 33). The database checks the token's
   signature and expiry itself, so a made-up or stale cookie gets a no.

   Imported by server pages only, never by a client component. */

export const MEMBER_COOKIE = "mr_member";

/** How long a yes is taken as read before the database is asked again. A
    rider the club rejects or removes is out within this time. */
const YES_MS = 2 * 60 * 1000;
/** How long a no is remembered, so a bad cookie cannot be used to make the
    server call the database over and over. */
const NO_MS = 30 * 1000;
const MAX_REMEMBERED = 1000;

const answers = new Map<string, { until: number; ok: Promise<boolean> }>();

/** False when the site has no database configured and is showing its
    built-in sample catalogue: there are no accounts, so there is no door. */
export function memberGateOn(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** When the token says it runs out, in ms. 0 if it does not read as a token.
    Only used to refuse the obviously dead ones without a network call; the
    database is what decides whether a token is real. */
function tokenExpiry(token: string): number {
  if (token.length > 4096 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return 0;
  try {
    const body = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(body)) as { exp?: unknown; sub?: unknown };
    if (typeof claims.exp !== "number" || typeof claims.sub !== "string") return 0;
    return claims.exp * 1000;
  } catch {
    return 0;
  }
}

async function askDatabase(token: string): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/is_approved`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    return res.ok && (await res.json()) === true;
  } catch {
    return false;
  }
}

export async function isApprovedMember(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const now = Date.now();
  const expires = tokenExpiry(token);
  if (expires <= now) return false;

  const kept = answers.get(token);
  if (kept && kept.until > now) return kept.ok;

  if (answers.size >= MAX_REMEMBERED) answers.clear();
  const entry = { until: now + NO_MS, ok: askDatabase(token) };
  answers.set(token, entry);
  const ok = await entry.ok;
  // A yes is kept a little longer, but never past the token's own expiry.
  if (ok) entry.until = Math.min(now + YES_MS, expires);
  return ok;
}
