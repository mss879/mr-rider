import { createHash } from "node:crypto";
import { productImageUrl } from "@/lib/images";
import { SITE_NAME, SITE_OG_IMAGE, SITE_OG_SIZE, absolute } from "@/lib/site";

/* The card a shared product link turns into on WhatsApp, Facebook, iMessage…

   A product's page is for approved riders only (src/lib/memberGate.ts), but
   the club shares product links in chats, and the card has to show the right
   bike. The card carries only what the open grids already show anyone: the
   name, the brand, the type and the first photo. Never the description, the
   sizes or the stock.

   Imported by server code only. */

/** Apps that fetch a link to draw its card. They run no sign-in, and some of
    them follow redirects, so /shop/[id] answers them in place instead of
    sending them on to /account.

    This is a courtesy, not a lock: anyone can claim one of these names, and
    all they get is the card and a "members only" note. */
const PREVIEW_APPS =
  /facebookexternalhit|Facebot|WhatsApp|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot|SkypeUriPreview|Viber|Pinterestbot|Snapchat|redditbot|vkShare|Iframely|Embedly/i;

export const isLinkPreviewApp = (userAgent: string | null): boolean =>
  PREVIEW_APPS.test(userAgent ?? "");

/** The same apps by the names they look for in robots.txt. */
export const PREVIEW_APP_ROBOTS = [
  "facebookexternalhit",
  "Facebot",
  "WhatsApp",
  "Twitterbot",
  "TelegramBot",
  "LinkedInBot",
  "Slackbot",
  "Slackbot-LinkExpanding",
  "Discordbot",
  "SkypeUriPreview",
  "Pinterestbot",
  "redditbot",
];

/** The photo's address when it sits in this project's own public storage,
    otherwise null. The server fetches nothing else to make a card. */
export function ownPhotoUrl(image: string | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const url = productImageUrl(image);
  if (!base || !url) return null;
  try {
    const u = new URL(url);
    return u.origin === new URL(base).origin && u.pathname.startsWith("/storage/v1/object/public/")
      ? u.toString()
      : null;
  } catch {
    return null;
  }
}

/** Where a product's card photo is served from. `v` comes from the photo, so
    a new photo gets a new address and no app keeps showing the old one. */
export function sharePhotoPath(id: string, image: string): string {
  const v = createHash("sha256").update(image).digest("hex").slice(0, 10);
  return `/shop/${encodeURIComponent(id)}/share.jpg?v=${v}`;
}

/** The og:image entry for a product. The club's own card stands in for a
    product that has no photo yet. */
export function shareImage(product: { id: string; name: string; image?: string }) {
  const { id, name, image } = product;
  if (image && ownPhotoUrl(image)) {
    // Absolute: WhatsApp does not resolve a relative og:image.
    return { url: absolute(sharePhotoPath(id, image)), ...SITE_OG_SIZE, alt: name, type: "image/jpeg" };
  }
  const elsewhere = productImageUrl(image);
  if (elsewhere) return { url: elsewhere, alt: name };
  return { url: absolute(SITE_OG_IMAGE), ...SITE_OG_SIZE, alt: SITE_NAME, type: "image/jpeg" };
}
