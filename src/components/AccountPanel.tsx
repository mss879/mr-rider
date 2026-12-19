"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  REFERRAL_CODE_MAX,
  cleanReferralCode,
  referralCodeError,
} from "@/lib/applications";
import { accountAccess } from "@/lib/accountAccess";
import { setMemberPass } from "@/lib/memberPass";
import { getSupabaseBrowser } from "@/lib/supabaseBrowser";
import { useSession } from "@/lib/useSession";

/* Rider accounts. Creating one only asks to come in: the club approves each
   account in /admin → Accounts before it can sign in (migration 33). Until
   then, and after a Reject or Remove, the sign-in is turned away here and the
   database refuses the account on its own. */

type Mode = "signin" | "signup";

/** Why the visitor is looking at a notice instead of the form. */
type Notice =
  /** Just asked for an account. */
  | "requested"
  /** Asked, and the email address has to be confirmed first. */
  | "confirm"
  /** Tried to sign in before the club approved the account. */
  | "pending"
  /** The club rejected or removed the account. */
  | "rejected";

const NOTICES: Record<Notice, { title: string; text: string }> = {
  requested: {
    title: "Request sent.",
    text: "The club reviews every new account. Once yours is approved you can sign in with the email and password you just chose.",
  },
  confirm: {
    title: "Check your inbox.",
    text: "Confirm your email address first. The club then reviews your account, and you can sign in once it is approved.",
  },
  pending: {
    title: "Waiting for approval.",
    text: "The club has not approved this account yet. You can sign in as soon as it does.",
  },
  rejected: {
    title: "Not approved.",
    text: "The club has not approved this account. Please contact the club if you think this is a mistake.",
  },
};

/** A same-origin path, or the default. Anything else is discarded. */
function safeNext(value: string | undefined): string {
  const fallback = "/inquiries";
  if (!value || value[0] !== "/") return fallback;
  if (/^[/\\]{2}/.test(value)) return fallback; // //host and /\host
  // A backslash anywhere, or whitespace/control the URL parser strips, can
  // move the origin. Normal path characters (including hyphens) are fine.
  if (/[\\\s\u0000-\u001f]/.test(value)) return fallback;
  return value;
}

const label = "mb-1.5 block font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const field =
  "w-full border border-line bg-chalk px-3 py-3 text-base sm:text-sm transition-colors duration-200 ease-out placeholder:text-ink-soft/60";
const notice =
  "border border-ink bg-chalk px-4 py-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink font-semibold";

/** Remembers the last automatic "go back" so it cannot go round in circles. */
const FORWARDED = "mr-rider:forwarded";

export default function AccountPanel({
  next,
  start = "signin",
}: {
  next?: string;
  /** Which tab to open on. Members-only pages send visitors here to ask for
      an account first. */
  start?: Mode;
}) {
  const sb = getSupabaseBrowser();
  const router = useRouter();
  const { session, ready } = useSession();

  const [mode, setMode] = useState<Mode>(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Notice | null>(null);

  /* Only ever bounce back to a path on this site. A leading "//" or "/\"
     both parse as an absolute URL — the URL spec treats a backslash as a
     slash — so "/\evil.example" would send a rider who just typed their
     password straight off-site. */
  const target = safeNext(next);

  /* An approved rider who lands here from a members-only page is already
     signed in (their pass for that page had run out, or the page was opened
     in a fresh tab). Renew the pass and take them back, once: a second bounce
     within half a minute stays here instead of going round in circles. */
  const cameFrom = next !== undefined && target === next;
  const token = session?.access_token;
  useEffect(() => {
    if (!token || outcome || !cameFrom) return;
    try {
      const last = JSON.parse(window.sessionStorage.getItem(FORWARDED) ?? "null") as
        | { to?: string; at?: number }
        | null;
      if (last?.to === target && Date.now() - (last.at ?? 0) < 30_000) return;
      window.sessionStorage.setItem(FORWARDED, JSON.stringify({ to: target, at: Date.now() }));
    } catch {
      return;
    }
    setMemberPass(token);
    router.replace(target);
  }, [token, outcome, cameFrom, target, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sb) return;
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const fullName = String(data.get("full_name") ?? "").trim();
    const referralCode = String(data.get("referral_code") ?? "");

    if (mode === "signup") {
      const problem = referralCodeError(referralCode);
      if (problem) {
        setError(`Referral code: ${problem}`);
        return;
      }
    }

    setBusy(true);
    setError(null);

    if (mode === "signup") {
      /* The database copies referral_code into the rider's profile when the
         account is created (handle_new_user, migration 28), cleaning and
         capping it again there — this metadata is the rider's own input. */
      const { data: res, error: err } = await sb.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName, referral_code: cleanReferralCode(referralCode) },
        },
      });
      if (err) {
        setBusy(false);
        setError(err.message);
        return;
      }
      // With email confirmation switched on there is no session yet.
      if (!res.session || !res.user) {
        setBusy(false);
        setOutcome("confirm");
        return;
      }
      // A new account is never signed in: it waits for the club. Asking
      // here signs it straight back out (the admin's own account aside).
      const access = await accountAccess(sb, res.user.id);
      setBusy(false);
      if (access === "approved") {
        setMemberPass(res.session.access_token);
        router.push(target);
      } else setOutcome(access === "rejected" ? "rejected" : "requested");
      return;
    }

    const { data: res, error: err } = await sb.auth.signInWithPassword({ email, password });
    if (err || !res.user) {
      setBusy(false);
      setError(err?.message ?? "Could not sign in. Please try again.");
      return;
    }
    const access = await accountAccess(sb, res.user.id);
    setBusy(false);
    if (access === "approved") {
      if (res.session) setMemberPass(res.session.access_token);
      router.push(target);
    } else if (access === "unknown") setError("Could not check your account. Please try again.");
    else setOutcome(access);
  }

  if (!sb) {
    return (
      <div className="mx-auto max-w-md px-6 py-20">
        <p className={notice}>
          Supabase is not configured — add NEXT_PUBLIC_SUPABASE_URL and
          NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local
        </p>
      </div>
    );
  }

  if (!ready && !outcome) {
    return (
      <p className="px-6 py-24 text-center font-mono text-[11px] uppercase tracking-[0.2em] text-ink-soft">
        Checking session…
      </p>
    );
  }

  /* ---------- signed in ---------- */

  if (session && !outcome) {
    const name =
      (session.user.user_metadata?.full_name as string | undefined)?.trim() || "";
    return (
      <div className="mx-auto w-full max-w-2xl px-6 py-16">
        <div className="border border-line bg-chalk p-8">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft">
            Signed in
          </p>
          <p className="headline mb-1 text-4xl">{name || "Rider"}.</p>
          <p className="mb-8 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-soft">
            {session.user.email}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/inquiries"
              className="bg-ink px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-chalk transition-colors duration-200 ease-out hover:bg-ink-soft"
            >
              My inquiries
            </Link>
            <Link
              href="/my-listings"
              className="border border-ink px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors duration-200 ease-out hover:bg-ink hover:text-chalk"
            >
              My listings
            </Link>
            <Link
              href="/sell"
              className="border border-ink px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors duration-200 ease-out hover:bg-ink hover:text-chalk"
            >
              Sell an item
            </Link>
            <Link
              href="/shop"
              className="border border-ink px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors duration-200 ease-out hover:bg-ink hover:text-chalk"
            >
              Shop the floor
            </Link>
            <button
              type="button"
              onClick={async () => {
                // Local scope: signing out here should not kill the rider's
                // session on their other devices.
                await sb.auth.signOut({ scope: "local" });
                router.refresh();
              }}
              className="border border-line px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-soft transition-colors duration-200 ease-out hover:border-ink hover:text-ink"
            >
              Sign out
            </button>
          </div>
        </div>
        <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.14em] leading-relaxed text-ink-soft">
          The club has approved this account: you can send inquiries and list items for sale. Full
          membership — dues, auction bidding and coaching — is applied for separately at{" "}
          <Link href="/apply" className="text-ink underline decoration-ink underline-offset-4 hover:text-ink-soft">
            /apply
          </Link>
          .
        </p>
      </div>
    );
  }

  /* ---------- asked for an account, or turned away ---------- */

  if (outcome) {
    return (
      <div className="mx-auto w-full max-w-md px-6 py-20 text-center">
        <p className="headline mb-3 text-4xl">{NOTICES[outcome].title}</p>
        <p role="status" className="mb-8 text-sm leading-relaxed text-ink-soft">
          {NOTICES[outcome].text}
        </p>
        <button
          type="button"
          onClick={() => {
            setOutcome(null);
            setMode("signin");
          }}
          className="bg-ink px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-chalk transition-colors duration-200 ease-out hover:bg-ink-soft"
        >
          Back to sign in
        </button>
      </div>
    );
  }

  /* ---------- signed out ---------- */

  return (
    <div className="mx-auto w-full max-w-md px-6 py-16">
      <div className="mb-6 flex">
        {(
          [
            ["signin", "Sign in"],
            ["signup", "Request account"],
          ] as const
        ).map(([value, text]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setMode(value);
              setError(null);
            }}
            className={`flex-1 px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] transition-colors duration-200 ease-out ${
              mode === value
                ? "bg-ink text-chalk"
                : "border border-line text-ink-soft hover:border-ink hover:text-ink"
            }`}
          >
            {text}
          </button>
        ))}
      </div>

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-5 border border-line bg-chalk p-8"
      >
        {mode === "signup" && (
          <div>
            <label htmlFor="ac-name" className={label}>
              Name
            </label>
            <input
              id="ac-name"
              name="full_name"
              required
              autoComplete="name"
              placeholder="Your name"
              className={field}
            />
          </div>
        )}
        <div>
          <label htmlFor="ac-email" className={label}>
            Email
          </label>
          <input
            id="ac-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@club.cc"
            className={field}
          />
        </div>
        <div>
          <label htmlFor="ac-pass" className={label}>
            Password
          </label>
          <input
            id="ac-pass"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            placeholder="••••••••"
            className={field}
          />
        </div>
        {mode === "signup" && (
          <div>
            <label htmlFor="ac-referral" className={label}>
              Referral code <span className="normal-case">(optional)</span>
            </label>
            <input
              id="ac-referral"
              name="referral_code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={REFERRAL_CODE_MAX}
              placeholder="From the member who referred you"
              className={field}
            />
          </div>
        )}
        {error && (
          <p role="alert" className={notice}>
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="bg-ink px-5 py-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-chalk transition-colors duration-200 ease-out hover:bg-ink-soft disabled:opacity-60"
        >
          {busy
            ? "Working…"
            : mode === "signup"
              ? "Request my account"
              : "Sign in"}
        </button>
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] leading-relaxed text-ink-soft">
          {mode === "signup"
            ? "The club approves every account before it can sign in. You will be able to sign in once yours is approved."
            : "New here? Request an account. The club approves each one before it can sign in."}
        </p>
      </form>
    </div>
  );
}
