/* ============================================================
   MR.RIDER · Launch countdown (migration 29)

   Until the launch time, every public page answers with the countdown
   instead of the site (see src/proxy.ts). At the launch time the site
   opens by itself: nothing has to be switched, deployed or cleared.

   Controlled from /admin → Launch, which edits the single row of
   public.site_settings: the launch time, whether the countdown is on at
   all, and the line printed under it.

   Kept free of supabase-js and Node APIs on purpose: the proxy imports
   it, and the proxy may run on an edge runtime.
   ============================================================ */

/** What the club asked for: 17 December 2026, 08:20 in Sri Lanka.
    Used until migration 29 has run, and whenever the database cannot be
    reached, so the countdown holds — and the site still opens on time —
    either way. */
export const DEFAULT_LAUNCH_AT = "2026-12-17T08:20:00+05:30";

export const DEFAULT_LAUNCH_MESSAGE =
  "The members-only floor opens to riders across Sri Lanka. Bikes, kit, coaching and the auction, all in one place.";

/** Sri Lanka keeps +05:30 all year (no daylight saving), so admin times
    convert with a fixed offset rather than a time-zone database. */
export const LAUNCH_TZ_OFFSET = "+05:30";
export const LAUNCH_TZ_LABEL = "Sri Lanka time";

export type LaunchSettings = {
  /** Countdown on. Off = the site is open whatever the launch time says. */
  gate: boolean;
  /** ISO timestamp the site opens at. */
  launchAt: string;
  message: string;
};

export const DEFAULT_SETTINGS: LaunchSettings = {
  gate: true,
  launchAt: DEFAULT_LAUNCH_AT,
  message: DEFAULT_LAUNCH_MESSAGE,
};

/** True while visitors should see the countdown instead of the site. */
export function isGateClosed(s: LaunchSettings, now = Date.now()): boolean {
  if (!s.gate) return false;
  const at = Date.parse(s.launchAt);
  return Number.isFinite(at) && now < at;
}

type SettingsRow = {
  launch_gate: boolean | null;
  launch_at: string | null;
  launch_message: string | null;
};

export function toSettings(row: SettingsRow | null | undefined): LaunchSettings {
  if (!row) return DEFAULT_SETTINGS;
  return {
    gate: row.launch_gate ?? DEFAULT_SETTINGS.gate,
    launchAt: row.launch_at ?? DEFAULT_SETTINGS.launchAt,
    message: row.launch_message?.trim() || DEFAULT_SETTINGS.message,
  };
}

/* ---------------------------------------------------------------
   Reading the settings — plain fetch against Supabase REST, cached
   briefly per server instance so a busy page does not cost a database
   round trip per request. A change in the admin reaches every visitor
   within CACHE_MS.
   --------------------------------------------------------------- */

const CACHE_MS = 20_000;
let cache: { at: number; value: LaunchSettings } | null = null;

export async function readLaunchSettings(): Promise<LaunchSettings> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let value = DEFAULT_SETTINGS;
  if (url && key) {
    try {
      const res = await fetch(
        `${url}/rest/v1/site_settings?id=eq.1&select=launch_gate,launch_at,launch_message`,
        {
          headers: { apikey: key, Authorization: `Bearer ${key}` },
          cache: "no-store",
          signal: AbortSignal.timeout(2500),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SettingsRow[];
        value = toSettings(rows[0]);
      }
      // 404 / 42P01: migration 29 has not run — the default stands.
    } catch {
      // Unreachable or slow: the default stands, and opens on time.
    }
  }
  cache = { at: Date.now(), value };
  return value;
}

/* ---------------------------------------------------------------
   Sri Lanka time <-> the admin's datetime-local field
   --------------------------------------------------------------- */

/** ISO timestamp → "2026-12-17T08:20" in Sri Lanka time. */
export function toLankaInput(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const shifted = new Date(t + 330 * 60_000); // +05:30
  return shifted.toISOString().slice(0, 16);
}

/** "2026-12-17T08:20" (Sri Lanka time) → ISO timestamp, or null. */
export function fromLankaInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const t = Date.parse(`${value}:00${LAUNCH_TZ_OFFSET}`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** "Thursday 17 December 2026 · 8:20 AM" in Sri Lanka time. */
export function formatLankaTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t);
  const date = d.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Colombo",
  });
  const time = d
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Colombo" })
    .toUpperCase();
  return `${date} · ${time}`;
}
