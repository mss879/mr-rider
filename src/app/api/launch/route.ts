import { isGateClosed, readLaunchSettings } from "@/lib/launch";

/* GET /api/launch — whether the countdown is up, and until when.

   Polled by the countdown page every 30 seconds, so a change made in
   /admin → Launch (an earlier or later time, or "Open the site now")
   reaches people already sitting on the countdown without a refresh.
   Public: it says nothing the countdown page does not already show. */

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await readLaunchSettings();
  const now = Date.now();
  return Response.json(
    { closed: isGateClosed(s, now), launchAt: Date.parse(s.launchAt), now },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
