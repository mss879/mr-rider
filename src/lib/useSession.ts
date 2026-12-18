"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { accountAccess, wasApproved, type Access } from "@/lib/accountAccess";
import { clearMemberPass, setMemberPass } from "@/lib/memberPass";
import { getSupabaseBrowser } from "@/lib/supabaseBrowser";

/** The rider's session, live — and only once the club has approved the
    account (see accountAccess). An account that is waiting, rejected or
    removed is signed back out and reads as "not signed in" everywhere this
    hook is used. `ready` guards the first paint so a signed-in visitor
    never flashes the signed-out state.

    The auth callback is deliberately synchronous — an async one can deadlock
    when a TOKEN_REFRESHED event fires a nested refresh. Do async work in a
    separate effect keyed on the session it hands back. */
export function useSession(): { session: Session | null; ready: boolean } {
  const sb = getSupabaseBrowser();
  const [session, setSession] = useState<Session | null>(null);
  // With no client configured there is no session to wait for, so this
  // starts ready rather than flipping a flag from inside the effect.
  const [ready, setReady] = useState(() => !getSupabaseBrowser());
  /** What the club decided, and for which account it was asked. */
  const [checked, setChecked] = useState<{ userId: string; access: Access } | null>(null);

  useEffect(() => {
    if (!sb) return;
    let alive = true;
    sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [sb]);

  const userId = session?.user.id;
  useEffect(() => {
    if (!sb || !userId) return;
    let alive = true;
    accountAccess(sb, userId).then((access) => {
      if (alive) setChecked({ userId, access });
    });
    return () => {
      alive = false;
    };
  }, [sb, userId]);

  const seen = settle(session, ready, checked);

  // Product pages are rendered on the server, which cannot see this browser's
  // sign-in: an approved rider's token goes along in a cookie, and is taken
  // away as soon as nobody approved is signed in (see memberPass).
  const token = seen.session?.access_token;
  const settled = seen.ready;
  useEffect(() => {
    if (!settled) return;
    if (token) setMemberPass(token);
    else clearMemberPass();
  }, [settled, token]);

  return seen;
}

/** What the rest of the site is told: signed in only when the club has
    approved the account. */
function settle(
  session: Session | null,
  ready: boolean,
  checked: { userId: string; access: Access } | null,
): { session: Session | null; ready: boolean } {
  if (!session) return { session: null, ready };

  const access = checked?.userId === session.user.id ? checked.access : null;
  if (access === "approved") return { session, ready: true };
  // Not answered yet, or the lookup failed: an account this browser has
  // already seen approved carries on; anyone else waits for the answer.
  if (access === null || access === "unknown") {
    if (wasApproved(session.user.id)) return { session, ready: true };
    return { session: null, ready: access !== null };
  }
  // Waiting, rejected or removed. accountAccess has signed it out.
  return { session: null, ready: true };
}
