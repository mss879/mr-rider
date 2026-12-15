"use client";

import { useState } from "react";
import ListingCard from "@/components/listings/ListingCard";
import { LISTINGS_PAGE, LISTING_CARD_COLUMNS, type ListingCardData } from "@/lib/listings";
import { getSupabaseBrowser } from "@/lib/supabaseBrowser";
import { btnLine } from "./styles";

/* The first page comes with the page itself; the rest are fetched when
   asked for. */
export default function ListingsGrid({ first, more: hasMore }: { first: ListingCardData[]; more: boolean }) {
  const [extra, setExtra] = useState<ListingCardData[]>([]);
  const [more, setMore] = useState(hasMore);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const items = [...first, ...extra];

  async function load() {
    const sb = getSupabaseBrowser();
    const last = items.at(-1);
    if (!sb || !last?.published_at || busy) return;
    setBusy(true);
    setFailed(false);
    /* Continues after the last card by date, not by counting rows: an item
       published or sold since the page was made would otherwise shift the
       count, and one card would show twice or not at all. */
    const { data, error } = await sb
      .from("member_listings")
      .select(LISTING_CARD_COLUMNS)
      .eq("status", "published")
      .lt("published_at", last.published_at)
      .order("published_at", { ascending: false })
      .limit(LISTINGS_PAGE + 1);
    setBusy(false);
    if (error) {
      setFailed(true);
      return;
    }
    const rows = data as unknown as ListingCardData[];
    setExtra((x) => [...x, ...rows.slice(0, LISTINGS_PAGE)]);
    setMore(rows.length > LISTINGS_PAGE);
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <ListingCard key={item.id} item={item} />
        ))}
      </div>
      {more && (
        <div className="mt-8 text-center">
          <button type="button" onClick={load} disabled={busy} className={btnLine}>
            {busy ? "Loading…" : "Show more items"}
          </button>
        </div>
      )}
      {failed && (
        <p role="alert" className="mt-4 text-center text-sm">
          Could not load more. Check your connection and try again.
        </p>
      )}
    </>
  );
}
