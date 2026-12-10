import { NextResponse, type NextRequest } from "next/server";
import { isGateClosed, readLaunchSettings } from "@/lib/launch";
import { PREVIEW_COOKIE, verifyPreview } from "@/lib/launchPreview";
import { renderLaunchPage } from "@/lib/launchPage";

/* The launch countdown (migration 29, /admin → Launch).

   While the countdown is up, every page in the matcher below answers with
   the countdown instead of the site. From the launch time on, requests
   pass straight through: the site opens by itself, with nothing to switch
   or redeploy.

   The countdown is served as 200 with noindex, not 503. WhatsApp,
   Facebook, iMessage and the other link unfurlers drop the preview card
   for any non-2xx answer, and sharing mr-rider.lk before launch is the
   whole point of the countdown. noindex (header and meta) keeps the
   countdown itself out of Google; once the site opens the real pages
   carry no noindex and are crawled as normal.

   Left out by the matcher, so they always work:
     /admin                the club signs in and runs the countdown here
     /api                  the admin's calls, and the countdown's own poll
     /_next, files with an extension (images, fonts, favicons, og.jpg)
     robots.txt, sitemap.xml, manifest.webmanifest */

export async function proxy(request: NextRequest) {
  // /Admin, /ADMIN… typed by hand: send them to the real back office
  // rather than the countdown.
  const path = request.nextUrl.pathname;
  if (/^\/admin(?:\/|$)/i.test(path) && !path.startsWith("/admin")) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin";
    return NextResponse.redirect(url, 308);
  }

  const settings = await readLaunchSettings();
  const now = Date.now();
  if (!isGateClosed(settings, now)) return NextResponse.next();

  // An admin walking the site before launch (Launch tab → Preview).
  if (await verifyPreview(request.cookies.get(PREVIEW_COOKIE)?.value)) {
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("X-Robots-Tag", "noindex");
    return res;
  }

  return new NextResponse(renderLaunchPage(settings, now), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Robots-Tag": "noindex",
    },
  });
}

export const config = {
  matcher: [
    "/((?!(?:admin|api)(?:/|$)|_next/|.*\\.[a-zA-Z0-9]+$).*)",
  ],
};
