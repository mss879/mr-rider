"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_SETTINGS,
  LAUNCH_TZ_LABEL,
  formatLankaTime,
  fromLankaInput,
  isGateClosed,
  toLankaInput,
  toSettings,
  type LaunchSettings,
} from "@/lib/launch";

/* Launch — public.site_settings (migration 29).

   While the countdown is on and the launch time is ahead, every public
   page shows the countdown; /admin keeps working. At the launch time the
   site opens by itself. "Open the site now" turns the countdown off at
   once; ticking it back on with a future time closes the site again.

   Changes reach visitors within about 20 seconds (the server keeps the
   setting briefly), and people already on the countdown pick them up
   within 30 seconds without refreshing. */

const label = "mb-1.5 block font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const field =
  "w-full border border-line bg-chalk px-3 py-3 text-base sm:text-sm transition-colors duration-200 ease-out placeholder:text-ink-soft/60";
const btnDark =
  "bg-ink px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-chalk transition-colors duration-200 ease-out hover:bg-ink-soft disabled:opacity-60";
const btnLine =
  "border border-ink px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] transition-colors duration-200 ease-out hover:bg-chalk disabled:opacity-60";
const note = "font-mono text-[11px] uppercase tracking-[0.14em] leading-relaxed";

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function left(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(t / 86400);
  const h = Math.floor((t % 86400) / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

export default function AdminLaunch({
  sb,
  session,
}: {
  sb: SupabaseClient;
  session: Session;
}) {
  const now = useNow();
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [saved, setSaved] = useState<LaunchSettings>(DEFAULT_SETTINGS);
  const [gate, setGate] = useState(true);
  const [when, setWhen] = useState(toLankaInput(DEFAULT_SETTINGS.launchAt));
  const [message, setMessage] = useState(DEFAULT_SETTINGS.message);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await sb
      .from("site_settings")
      .select("launch_gate,launch_at,launch_message")
      .eq("id", 1)
      .maybeSingle();
    setLoading(false);
    if (err || !data) {
      setMissing(true);
      return;
    }
    setMissing(false);
    const s = toSettings(data);
    setSaved(s);
    setGate(s.gate);
    setWhen(toLankaInput(s.launchAt));
    setMessage(data.launch_message ?? "");
  }, [sb]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads its own data; state lands in the async callback
    load();
  }, [load]);

  async function save(patch: { launch_gate: boolean; launch_at: string; launch_message: string }, done: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error: err } = await sb.from("site_settings").update(patch).eq("id", 1);
    setBusy(false);
    if (err) {
      setError(`Could not save: ${err.message}`);
      return;
    }
    setNotice(done);
    await load();
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault();
    const iso = fromLankaInput(when);
    if (!iso) {
      setError("Pick a date and time for the launch.");
      return;
    }
    save(
      { launch_gate: gate, launch_at: iso, launch_message: message.trim() },
      gate && Date.parse(iso) > Date.now()
        ? "Saved. The countdown shows the new time within about 20 seconds."
        : "Saved. The site is open — visitors get it within about 20 seconds.",
    );
  }

  function openNow() {
    if (!window.confirm("Open the site to everyone now? The countdown comes down for all visitors.")) return;
    save(
      { launch_gate: false, launch_at: saved.launchAt, launch_message: message.trim() },
      "The site is open. Visitors get it within about 20 seconds.",
    );
  }

  async function preview(on: boolean) {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/launch/preview", {
      method: on ? "POST" : "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(j?.error ?? "Could not start the preview.");
      return;
    }
    if (on) {
      setNotice("Preview on for this browser for 12 hours. Visitors still see the countdown.");
      window.open("/", "_blank", "noopener");
    } else {
      setNotice("Preview ended. This browser sees the countdown again.");
    }
  }

  const closed = !missing && isGateClosed(saved, now);
  const target = Date.parse(saved.launchAt);

  return (
    <section className="mb-14 max-w-3xl">
      <h2 className="headline mb-2 text-3xl">Launch.</h2>
      <p className={`${note} mb-8 text-ink-soft`}>
        The countdown visitors see before the site opens · {LAUNCH_TZ_LABEL}
      </p>

      {loading ? (
        <p className={`${note} text-ink-soft`}>Loading…</p>
      ) : missing ? (
        <p className="border border-ink bg-chalk px-4 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
          Run migration 29 (supabase/migrations/29_launch_countdown.sql) in the Supabase SQL editor, then press Refresh.
          Until then the countdown runs to {formatLankaTime(DEFAULT_SETTINGS.launchAt)}.
        </p>
      ) : (
        <>
          <div className={`mb-8 p-6 ${closed ? "bg-ink text-chalk" : "border border-line bg-chalk"}`}>
            <p className={`${note} mb-2 ${closed ? "text-chalk/70" : "text-ink-soft"}`}>
              {closed ? "Countdown is up · site closed to visitors" : "Site is open to everyone"}
            </p>
            {closed ? (
              <>
                <p className="headline text-[clamp(2rem,5vw,3.25rem)] tabular-nums">{left(target - now)}</p>
                <p className={`${note} mt-2 text-chalk/70`}>Opens {formatLankaTime(saved.launchAt)}</p>
              </>
            ) : (
              <p className="headline text-[clamp(2rem,5vw,3.25rem)]">Doors open.</p>
            )}
          </div>

          <form onSubmit={onSave} className="flex flex-col gap-6 border border-line bg-chalk p-6 sm:p-8">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={gate}
                onChange={(e) => setGate(e.target.checked)}
                className="mt-0.5 size-4 accent-black"
              />
              <span>
                <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.16em]">
                  Countdown on
                </span>
                <span className={`${note} block text-ink-soft`}>
                  Untick to open the site now, whatever the time below says
                </span>
              </span>
            </label>

            <div>
              <label htmlFor="launch-at" className={label}>
                Opens at ({LAUNCH_TZ_LABEL})
              </label>
              <input
                id="launch-at"
                type="datetime-local"
                required
                value={when}
                onChange={(e) => setWhen(e.target.value)}
                className={field}
              />
              <p className={`${note} mt-2 text-ink-soft`}>
                The site opens by itself at this time — nothing else to do.
              </p>
            </div>

            <div>
              <label htmlFor="launch-msg" className={label}>
                Line under the countdown
              </label>
              <textarea
                id="launch-msg"
                rows={3}
                maxLength={280}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={DEFAULT_SETTINGS.message}
                className={field}
              />
            </div>

            {error && (
              <p role="alert" className="border border-ink bg-chalk px-4 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className={`${note} border border-line bg-paper-2 px-4 py-3`}>
                {notice}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy} className={btnDark}>
                {busy ? "Saving…" : "Save"}
              </button>
              {closed && (
                <button type="button" disabled={busy} onClick={openNow} className={btnLine}>
                  Open the site now
                </button>
              )}
            </div>
          </form>

          <div className="mt-8 border border-line p-6">
            <p className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em]">
              Preview the site
            </p>
            <p className={`${note} mb-4 text-ink-soft`}>
              Walk the real site in this browser while visitors still see the countdown. Lasts 12 hours.
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => preview(true)} className={btnDark}>
                Preview the site
              </button>
              <button type="button" onClick={() => preview(false)} className={btnLine}>
                End preview
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
