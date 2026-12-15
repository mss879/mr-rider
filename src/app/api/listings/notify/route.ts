import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { adminEmailFor } from "@/lib/languages";
import { listingPrice, type ReviewAction } from "@/lib/listings";
import { escapeHtml, resendConfigured, sendEmail } from "@/lib/resend";
import { SITE_URL } from "@/lib/site";

/* After a step on a member listing: refresh the public pages, and email the
 * other side.
 *
 *   seller submits or changes an item  → the club
 *   club publishes, asks or declines   → the seller
 *
 * A public HTTP endpoint, so nothing in the request is trusted except the
 * caller's own session. The event is claimed in the database as that person
 * (claim_listing_event, migration 30): only whoever made the change can claim
 * it, once, within ten minutes. Replaying the request sends nothing, and the
 * words of the email come from the database, never from the request. The step
 * itself is already saved: if anything here fails, only the email is lost.
 */

type Claimed = {
  listing_id: string;
  action: ReviewAction | "submitted" | "resubmitted" | "withdrawn";
  actor_role: "seller" | "admin";
  note: string;
  title: string;
  price: number;
  seller_name: string;
  seller_city: string;
  seller_email: string;
};

type Mail = { subject: string; heading: string; lines: string[]; note?: string; cta: string; href: string };

function mailFor(e: Claimed): Mail | null {
  if (e.actor_role === "seller") {
    if (e.action !== "submitted" && e.action !== "resubmitted") return null;
    return {
      subject: `${e.action === "submitted" ? "New item to check" : "Changed item to check"}: ${e.title}`,
      heading: `${e.seller_name} wants to sell: ${e.title}`,
      lines: [`${listingPrice(e.price)} · ${e.seller_city}`, "Check the photos, the proof and the details before it goes live."],
      cta: "Open the back office",
      href: `${SITE_URL}/admin#listings`,
    };
  }
  switch (e.action) {
    case "published":
      return {
        subject: `Your item is live: ${e.title}`,
        heading: `${e.title} is live.`,
        lines: [
          "The club has checked your item and it is now under Daily Listings.",
          "When it sells, mark it as sold in My listings so riders stop calling you.",
        ],
        cta: "See your listing",
        href: `${SITE_URL}/daily-listings/${e.listing_id}`,
      };
    case "needs_info":
      return {
        subject: `One more thing before it goes live: ${e.title}`,
        heading: `The club needs something more for ${e.title}.`,
        lines: ["Open My listings, make the change and send it again."],
        note: e.note,
        cta: "Open My listings",
        href: `${SITE_URL}/my-listings`,
      };
    case "rejected":
      return {
        subject: `About your listing: ${e.title}`,
        heading: `The club could not approve ${e.title}.`,
        lines: [],
        note: e.note,
        cta: "Open My listings",
        href: `${SITE_URL}/my-listings`,
      };
    default:
      return null;
  }
}

function render(m: Mail): { html: string; text: string } {
  const text = [m.heading, "", ...m.lines, ...(m.note ? ["", m.note] : []), "", `${m.cta}: ${m.href}`].join("\n");
  const p = (s: string) => `<p style="margin:0 0 14px">${escapeHtml(s)}</p>`;
  const html = `
    <div style="font-family:ui-monospace,Menlo,monospace;line-height:1.6;color:#16181d">
      <p style="letter-spacing:.18em;text-transform:uppercase;font-size:11px;color:#5a5f6b;margin:0 0 12px">
        MR.RIDER · member listings
      </p>
      <p style="margin:0 0 16px"><strong>${escapeHtml(m.heading)}</strong></p>
      ${m.note ? `<blockquote style="margin:0 0 16px;padding:12px 16px;border-left:3px solid #16181d;background:#f6f5f2;white-space:pre-wrap">${escapeHtml(m.note)}</blockquote>` : ""}
      ${m.lines.map(p).join("")}
      <p style="margin:20px 0 0">
        <a href="${escapeHtml(m.href)}" style="background:#16181d;color:#fbfaf8;padding:12px 20px;text-decoration:none;letter-spacing:.16em;text-transform:uppercase;font-size:11px">${escapeHtml(m.cta)}</a>
      </p>
    </div>
  `.trim();
  return { html, text };
}

export async function POST(request: Request) {
  const [scheme, token] = (request.headers.get("authorization") ?? "").split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { eventId?: unknown } | null;
  const eventId = body?.eventId;
  if (typeof eventId !== "number" || !Number.isSafeInteger(eventId) || eventId < 1) {
    return Response.json({ ok: false }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return Response.json({ ok: false }, { status: 503 });

  // Bound to the caller's own token: the database decides what they may claim.
  const sb = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) }),
    },
  });
  const { data, error } = await sb.rpc("claim_listing_event", { p_event: eventId });
  if (error) return Response.json({ ok: false }, { status: 403 });
  const event = data as Claimed | null;
  if (!event) return Response.json({ ok: true, skipped: "nothing-to-do" });

  revalidatePath("/daily-listings");
  revalidatePath(`/daily-listings/${event.listing_id}`);

  const mail = mailFor(event);
  const to = event.actor_role === "seller" ? adminEmailFor("en") : event.seller_email;
  if (!mail || !to || !resendConfigured()) return Response.json({ ok: true, notified: false });

  const sent = await sendEmail({
    to,
    subject: mail.subject,
    ...render(mail),
    // The club can press reply and reach the seller.
    replyTo: event.actor_role === "seller" ? event.seller_email : undefined,
  });
  return Response.json({ ok: true, notified: sent.sent });
}
