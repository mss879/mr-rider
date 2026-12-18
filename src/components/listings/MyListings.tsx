"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RowsSkeleton } from "@/components/listings/Skeletons";
import { removeFiles, signUploads } from "@/lib/listingFiles";
import {
  PHOTO_BUCKET,
  announceListingEvent,
  closeListing,
  listingError,
  listingPrice,
  type ListingStatus,
} from "@/lib/listings";
import { getSupabaseBrowser } from "@/lib/supabaseBrowser";
import { useSession } from "@/lib/useSession";
import { alertBox, btnDark, btnLine, btnQuiet, mono } from "./styles";

/* The seller's own items and where each one stands. */

type Row = {
  id: string;
  status: ListingStatus;
  title: string;
  price: number;
  submitted_at: string;
  created_at: string;
  member_listing_private: { upload_photos: string[]; review_note: string } | null;
};

const COLUMNS =
  "id,status,title,price,submitted_at,created_at,member_listing_private(upload_photos,review_note)";
const PAGE = 20;

const STATUS: Record<ListingStatus, { label: string; text: string; strong: boolean }> = {
  submitted: { label: "In review", text: "The club is checking it. You will get an email.", strong: false },
  needs_info: { label: "Needs a change", text: "The club needs something more before it can go live.", strong: true },
  published: { label: "Live", text: "On the site under Daily Listings.", strong: true },
  rejected: { label: "Not accepted", text: "The club did not approve this item.", strong: false },
  sold: { label: "Sold", text: "Marked as sold. Your number is no longer shown.", strong: false },
  withdrawn: { label: "Withdrawn", text: "Off the site. You can send it for approval again.", strong: false },
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function MyListings() {
  const sb = getSupabaseBrowser();
  const { session, ready } = useSession();
  const userId = session?.user.id;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (from = 0) => {
      if (!sb || !userId) return;
      const { data, error: err } = await sb
        .from("member_listings")
        .select(COLUMNS)
        .eq("seller_id", userId)
        .order("created_at", { ascending: false })
        .range(from, from + PAGE);
      if (err) {
        setError(listingError(err));
        setRows((r) => r ?? []);
        return;
      }
      const got = data as unknown as Row[];
      const page = got.slice(0, PAGE);
      setError(null);
      setMore(got.length > PAGE);
      setRows((r) => (from ? [...(r ?? []), ...page] : page));
      const urls = await signUploads(
        sb,
        page.flatMap((r) => r.member_listing_private?.upload_photos.slice(0, 1) ?? []),
      );
      setThumbs((t) => ({ ...t, ...urls }));
    },
    [sb, userId],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads its own data; state lands in the async callback
    load();
  }, [load]);

  async function close(row: Row, action: "sold" | "withdrawn") {
    if (!sb || !session) return;
    const question =
      action === "sold"
        ? `Mark "${row.title}" as sold? Your number stops being shown.`
        : `Take "${row.title}" down?`;
    if (!window.confirm(question)) return;
    setBusy(row.id);
    const res = await closeListing(sb, row.id, action);
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    announceListingEvent(session.access_token, res.eventId);
    void removeFiles(sb, PHOTO_BUCKET, res.removePhotos);
    setError(null);
    setRows((r) => r?.map((x) => (x.id === row.id ? { ...x, status: action } : x)) ?? null);
  }

  if (!ready || (session && !rows)) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-12">
        <RowsSkeleton />
      </div>
    );
  }

  if (!sb || !session) {
    return (
      // Tall enough that the footer does not jump up when this replaces the skeleton.
      <div className="mx-auto min-h-[70svh] max-w-md px-6 py-20 text-center">
        <p className="headline mb-3 text-4xl">Sign in first.</p>
        <p className="mb-8 text-sm leading-relaxed text-ink-soft">Your listings live with your rider account.</p>
        <Link href="/account?next=%2Fmy-listings" className={`${btnDark} inline-block`}>
          Sign in / request an account
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-[70svh] max-w-4xl px-6 py-12">
      {error && (
        <p role="alert" className={`${alertBox} mb-6`}>
          {error}
        </p>
      )}
      {rows!.length === 0 ? (
        <div className="border border-line bg-chalk px-6 py-20 text-center">
          <p className="headline mb-3 text-4xl">Nothing listed yet.</p>
          <p className="mb-8 text-sm leading-relaxed text-ink-soft">
            List your first item. The club checks it, then riders can buy it.
          </p>
          <Link href="/sell" className={`${btnDark} inline-block`}>
            Sell an item
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-6 flex justify-end">
            <Link href="/sell" className={btnDark}>
              Sell another item
            </Link>
          </div>
          <ul className="flex flex-col gap-4">
            {rows!.map((r) => {
              const s = STATUS[r.status];
              const note = r.member_listing_private?.review_note;
              const thumb = thumbs[r.member_listing_private?.upload_photos[0] ?? ""];
              const editable = ["submitted", "needs_info", "published", "withdrawn"].includes(r.status);
              return (
                <li key={r.id} className="flex flex-col gap-5 border border-line bg-chalk p-5 sm:flex-row">
                  <div className="size-28 shrink-0 overflow-clip border border-line bg-white">
                    {thumb && (
                      // A signed link to a private file; the optimiser cannot read it.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumb} alt="" className="size-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span
                        className={`${mono} px-2 py-1 font-semibold ${
                          s.strong ? "bg-ink text-chalk" : "border border-line text-ink-soft"
                        }`}
                      >
                        {s.label}
                      </span>
                      <span className={`${mono} text-ink-soft`}>Sent {day(r.submitted_at)}</span>
                    </div>
                    <p className="break-words font-display text-xl font-bold uppercase leading-tight tracking-wide">
                      {r.title}
                    </p>
                    <p className="mb-1 font-display text-lg font-bold tracking-wide">{listingPrice(r.price)}</p>
                    <p className="text-sm leading-relaxed text-ink-soft">{s.text}</p>
                    {note && (r.status === "needs_info" || r.status === "rejected") && (
                      <p className="mt-3 whitespace-pre-line break-words border-l-2 border-ink pl-3 text-sm leading-relaxed">
                        {note}
                      </p>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2">
                      {(r.status === "published" || r.status === "sold") && (
                        <Link href={`/daily-listings/${r.id}`} className={btnLine}>
                          View
                        </Link>
                      )}
                      {editable && (
                        <Link
                          href={`/sell?edit=${r.id}`}
                          className={r.status === "needs_info" ? btnDark : btnQuiet}
                        >
                          {r.status === "needs_info"
                            ? "Fix and send again"
                            : r.status === "withdrawn"
                              ? "List it again"
                              : "Change"}
                        </Link>
                      )}
                      {r.status === "published" && (
                        <button
                          type="button"
                          disabled={busy === r.id}
                          onClick={() => close(r, "sold")}
                          className={btnDark}
                        >
                          Mark as sold
                        </button>
                      )}
                      {["submitted", "needs_info", "published"].includes(r.status) && (
                        <button
                          type="button"
                          disabled={busy === r.id}
                          onClick={() => close(r, "withdrawn")}
                          className={btnQuiet}
                        >
                          Take down
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {more && (
            <div className="mt-8 text-center">
              <button type="button" onClick={() => load(rows!.length)} className={btnLine}>
                Show older listings
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
