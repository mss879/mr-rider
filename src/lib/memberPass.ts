"use client";

/* Browser half of the members' door (src/lib/memberGate.ts).

   Product pages are rendered on the server, and the rider's sign-in lives in
   this browser, so the server cannot see it on its own. While an approved
   rider is signed in, their sign-in token rides along to /shop pages in this
   cookie and the server checks it with the database. It is taken away the
   moment they sign out or the club turns the account away.

   The cookie proves nothing by itself: the server asks the database about the
   token every time it matters. It is the same token Supabase already keeps in
   this browser, limited to /shop so it is not sent with every image. */

const COOKIE = "mr_member";

let current: string | null | undefined;

function write(value: string, maxAge: number) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE}=${value}; Path=/shop; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

/** Call with the token of an approved, signed-in rider. */
export function setMemberPass(token: string) {
  if (current === token) return;
  current = token;
  // Supabase tokens last an hour and are replaced before they run out.
  write(token, 60 * 60);
}

/** Call when nobody approved is signed in. */
export function clearMemberPass() {
  if (current === null) return;
  current = null;
  write("", 0);
}
