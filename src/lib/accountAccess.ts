"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

/* The club's door (migration 33).

   Creating an account only asks to come in. Nobody is signed in on this
   site until the club has pressed Approve on their account in
   /admin → Accounts, and a Reject, Reset or Remove there puts them out
   again.

   This file is the website's half: it asks the database what the club
   decided and signs an unapproved account straight back out, so the pages
   never show it as signed in. The database is the real lock. It refuses
   an unapproved account's inquiries, files and listings on its own,
   whatever the browser does. */

export type Access =
  /** The club approved this account, or it is the admin. */
  | "approved"
  /** Waiting for the club (pending or paid). */
  | "pending"
  /** The club said no, or removed the account. */
  | "rejected"
  /** The lookup failed (offline, timeout). Nothing is decided. */
  | "unknown";

const REMEMBERED = "mr-rider:approved";

/** How long an approval is taken as read before the club is asked again. */
const FRESH_MS = 5 * 60 * 1000;

/** One lookup for each account, shared by every component that asks, and
    asked again once it is five minutes old (when a component next asks, never
    on a timer). Only an approval is kept: a "not yet" is asked again the next
    time, so a rider the club has just approved gets in without a reload. */
const lookups = new Map<string, { at: number; result: Promise<Access> }>();

export function accountAccess(sb: SupabaseClient, userId: string): Promise<Access> {
  const kept = lookups.get(userId);
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.result;

  const lookup = {
    at: Date.now(),
    result: readAccess(sb, userId).then((access) => {
      if (access !== "approved" && lookups.get(userId) === lookup) lookups.delete(userId);
      return access;
    }),
  };
  lookups.set(userId, lookup);
  return lookup.result;
}

async function readAccess(sb: SupabaseClient, userId: string): Promise<Access> {
  const { data, error } = await sb
    .from("profiles")
    .select("status,is_admin")
    .eq("id", userId)
    .abortSignal(AbortSignal.timeout(8000))
    .maybeSingle();
  if (error) return "unknown";

  const row = data as { status?: string; is_admin?: boolean } | null;
  // No profile at all: the club removed the account and this sign-in is
  // what is left of it.
  const access: Access = !row
    ? "rejected"
    : row.is_admin || row.status === "active"
      ? "approved"
      : row.status === "rejected"
        ? "rejected"
        : "pending";

  remember(userId, access === "approved");
  if (access !== "approved") {
    // This browser only. The club's decision already holds everywhere.
    await sb.auth.signOut({ scope: "local" });
  }
  return access;
}

/** True when this browser last saw the club's approval for this account.
    Lets an approved rider's page paint as signed in without waiting for the
    lookup; the lookup still runs and has the last word. */
export function wasApproved(userId: string): boolean {
  try {
    return window.localStorage.getItem(REMEMBERED) === userId;
  } catch {
    return false;
  }
}

function remember(userId: string, approved: boolean) {
  try {
    if (approved) window.localStorage.setItem(REMEMBERED, userId);
    else if (window.localStorage.getItem(REMEMBERED) === userId) {
      window.localStorage.removeItem(REMEMBERED);
    }
  } catch {
    // Private mode or storage disabled: the page just waits for the lookup.
  }
}
