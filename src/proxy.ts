import { NextResponse, type NextRequest } from "next/server";
import { isGateClosed, readLaunchSettings } from "@/lib/launch";
import { PREVIEW_COOKIE, verifyPreview } from "@/lib/launchPreview";
import { renderLaunchPage } from "@/lib/launchPage";

/* The launch countdown (migration 29, /admin → Launch).

   While the countdown is up, every page in the matcher below answers with
   the countdown instead of the site. From the launch time on, requests
   pass straight through: the site opens by itself, with nothing to switch
   or redeploy.

   The countdown is served as 503 Service Unavailable with Retry-After:
   the standard way to tell Google "closed for now, come back then". It
   keeps the countdown out of the index and does not count against the
   pages once they open.

   Left out by the matcher, so they always work:
     /admin                the club signs in and runs the countdown here
     /api                  the admin's calls, and the countdown's own poll
     /_next, files with an extension (images, fonts, favicons, og.jpg)
     robots.txt, sitemap.xml, manifest.webmanifest */

export async function proxy(request: NextRequest) {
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

  const secondsLeft = Math.ceil((Date.parse(settings.launchAt) - now) / 1000);
  return new NextResponse(renderLaunchPage(settings, now), {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      // Capped at a day so crawlers keep checking back in the run-up.
      "Retry-After": String(Math.min(Math.max(secondsLeft, 60), 86_400)),
      "X-Robots-Tag": "noindex",
    },
  });
}

export const config = {
  matcher: [
    "/((?!(?:admin|api)(?:/|$)|_next/|.*\\.[a-zA-Z0-9]+$).*)",
  ],
};
