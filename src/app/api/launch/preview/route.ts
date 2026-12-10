import { PREVIEW_COOKIE, PREVIEW_HOURS, signPreview } from "@/lib/launchPreview";

/* POST /api/launch/preview — let a signed-in admin see the real site
   while the countdown is up. DELETE ends the preview.

   The caller's own Supabase session token is the proof: it is checked
   against public.is_super_admin() under that session, so only an admin
   gets the cookie. The cookie is httpOnly and signed with a server-only
   secret, so it cannot be copied out of the page or forged. */

export const dynamic = "force-dynamic";

function bearer(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token : null;
}

async function isAdmin(token: string): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/is_super_admin`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return res.ok && (await res.json()) === true;
  } catch {
    return false;
  }
}

const cookieFlags = (maxAge: number) =>
  `Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${
    process.env.NODE_ENV === "production" ? "; Secure" : ""
  }`;

export async function POST(request: Request) {
  const token = bearer(request);
  if (!token || !(await isAdmin(token))) {
    return Response.json({ error: "Admins only." }, { status: 403 });
  }
  const value = await signPreview(Date.now() + PREVIEW_HOURS * 3_600_000);
  if (!value) {
    return Response.json(
      { error: "Preview is not configured on the server (SUPABASE_SERVICE_ROLE_KEY is missing)." },
      { status: 500 },
    );
  }
  return Response.json(
    { ok: true, hours: PREVIEW_HOURS },
    {
      headers: {
        "Set-Cookie": `${PREVIEW_COOKIE}=${value}; ${cookieFlags(PREVIEW_HOURS * 3600)}`,
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function DELETE() {
  return Response.json(
    { ok: true },
    {
      headers: {
        "Set-Cookie": `${PREVIEW_COOKIE}=; ${cookieFlags(0)}`,
        "Cache-Control": "no-store",
      },
    },
  );
}
