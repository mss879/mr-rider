"use client";

import Link from "next/link";
import { useState } from "react";
import { listingError, sellerWhatsapp } from "@/lib/listings";
import { getSupabaseBrowser } from "@/lib/supabaseBrowser";
import { useSession } from "@/lib/useSession";
import { btnDark, btnLine } from "./styles";

/* The seller's number, for signed-in riders. It is not in the page at all
   until a rider asks for it: the database hands it out one listing at a
   time (listing_contact, migration 30), so nobody can collect them. */
export default function SellerContact({ id, title }: { id: string; title: string }) {
  const sb = getSupabaseBrowser();
  const { session, ready } = useSession();
  const [contact, setContact] = useState<{ phone: string; whatsapp: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reveal() {
    if (!sb || busy) return;
    setBusy(true);
    setError(null);
    const { data, error: err } = await sb.rpc("listing_contact", { p_listing: id });
    setBusy(false);
    if (err || !data) setError(listingError(err));
    else setContact(data as { phone: string; whatsapp: boolean });
  }

  if (!ready) return <div aria-hidden className="h-11 w-full animate-pulse bg-line/50" />;

  if (!session) {
    return (
      <Link
        href={`/account?next=${encodeURIComponent(`/daily-listings/${id}`)}`}
        className={`${btnDark} block`}
      >
        Sign in to contact the seller
      </Link>
    );
  }

  if (contact) {
    const wa = contact.whatsapp ? sellerWhatsapp(contact.phone, title) : "";
    return (
      <div className="flex flex-col gap-3">
        <p className="font-display text-2xl font-bold tracking-wide">{contact.phone}</p>
        <div className="flex flex-wrap gap-3">
          <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={`${btnDark} flex-1`}>
            Call
          </a>
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className={`${btnLine} flex-1`}>
              WhatsApp
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <button type="button" onClick={reveal} disabled={busy} className={`${btnDark} w-full`}>
        {busy ? "One moment…" : "Show the seller's number"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}
