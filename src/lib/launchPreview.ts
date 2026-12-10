/* Server-only half of the launch countdown: the admin preview cookie.
   Imported by src/proxy.ts and /api/launch/preview, never by a client
   component — it reads a server secret. */

/* ---------------------------------------------------------------
   Admin preview — lets a signed-in admin walk the real site while the
   countdown is up. /api/launch/preview checks the admin's session and
   sets an httpOnly cookie signed with a server-only secret; the proxy
   only has to check the signature, not call the database.
   --------------------------------------------------------------- */

export const PREVIEW_COOKIE = "mr_preview";
export const PREVIEW_HOURS = 12;

function previewSecret(): string | null {
  return (
    process.env.LAUNCH_PREVIEW_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    null
  );
}

async function hmac(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(`mr-rider/launch-preview/${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  let out = "";
  for (const b of sig) out += b.toString(16).padStart(2, "0");
  return out;
}

/** "<expiry ms>.<signature>", or null when no secret is configured. */
export async function signPreview(expiresAt: number): Promise<string | null> {
  const secret = previewSecret();
  if (!secret) return null;
  return `${expiresAt}.${await hmac(secret, String(expiresAt))}`;
}

export async function verifyPreview(value: string | undefined): Promise<boolean> {
  if (!value) return false;
  const secret = previewSecret();
  if (!secret) return false;
  const [exp, sig] = value.split(".");
  const expiresAt = Number(exp);
  if (!sig || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const expected = await hmac(secret, exp);
  // Length-checked, constant-time comparison.
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}
