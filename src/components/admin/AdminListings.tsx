"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { RowsSkeleton } from "@/components/listings/Skeletons";
import {
  alertBox,
  btnDark,
  btnLine,
  btnQuiet,
  field,
  label,
  mono,
} from "@/components/listings/styles";
import { publishPhotos, removeFiles, signUploads } from "@/lib/listingFiles";
import {
  PHOTO_BUCKET,
  UPLOAD_BUCKET,
  announceListingEvent,
  conditionLabel,
  listingCategory,
  listingError,
  listingPrice,
  reviewListing,
  type ListingStatus,
  type PrivateDetails,
  type PublicListing,
  type ReviewAction,
  type ReviewChecks,
} from "@/lib/listings";

/* Member Listings — riders' items waiting for the club (migration 30).

   An item goes live only from here: all three checks ticked, and only the
   version that was on screen. If the seller changes it meanwhile, the
   database refuses and asks for a refresh. */

type Row = PublicListing & {
  revision: number;
  submitted_at: string;
  member_listing_private: PrivateDetails | null;
  seller: { email: string; full_name: string; status: string } | null;
};

type Event = {
  id: number;
  actor_role: "seller" | "admin";
  action: string;
  note: string;
  created_at: string;
};

const COLUMNS =
  "id,status,revision,title,category,brand,model,size,year,condition,usage,description,price,photos,seller_name,seller_city,published_at,submitted_at," +
  "member_listing_private(phone,whatsapp,upload_photos,proof_files,serial_number,proof_note,review_note)," +
  // Named, because sellers and contact look-ups both link listings to profiles.
  "seller:profiles!member_listings_seller_id_fkey(email,full_name,status)";

const PAGE = 10;

const VIEWS: { id: string; label: string; statuses: ListingStatus[]; empty: string }[] = [
  { id: "review", label: "To check", statuses: ["submitted"], empty: "Nothing to check. New items appear here as soon as a rider sends one." },
  { id: "waiting", label: "Waiting on seller", statuses: ["needs_info"], empty: "No seller owes you an answer." },
  { id: "live", label: "Live", statuses: ["published"], empty: "No member items on the site right now." },
  { id: "closed", label: "Closed", statuses: ["sold", "rejected", "withdrawn"], empty: "Nothing sold, declined or withdrawn yet." },
];

const CHECKS: { key: keyof ReviewChecks; text: string }[] = [
  { key: "condition", text: "The photos show the condition the seller describes" },
  { key: "genuine", text: "The proof shows the item is genuine" },
  { key: "details", text: "The title, details and price are complete and make sense" },
];

const ACTION_TEXT: Record<string, string> = {
  submitted: "Seller sent it for approval",
  resubmitted: "Seller changed it and sent it again",
  withdrawn: "Seller took it down",
  sold: "Marked as sold",
  published: "Club approved it",
  relisted: "Club put it back on sale",
  needs_info: "Club asked for more",
  rejected: "Club declined it",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function AdminListings({
  sb,
  session,
  onChanged,
}: {
  sb: SupabaseClient;
  session: Session;
  onChanged: () => void;
}) {
  const [viewId, setViewId] = useState(VIEWS[0].id);
  const view = VIEWS.find((v) => v.id === viewId) ?? VIEWS[0];
  const [rows, setRows] = useState<Row[] | null>(null);
  const [more, setMore] = useState(false);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    async (from = 0) => {
      const { data, error: err } = await sb
        .from("member_listings")
        .select(COLUMNS)
        .in("status", view.statuses)
        // To check: whoever has waited longest is first. Elsewhere: newest.
        .order("submitted_at", { ascending: view.id === "review" })
        .order("id")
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
      const signed = await signUploads(
        sb,
        page.flatMap((r) => r.member_listing_private?.upload_photos ?? []),
      );
      setLinks((l) => ({ ...l, ...signed }));
    },
    [sb, view],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads its own data; state lands in the async callback
    load();
  }, [load]);

  function finished(id: string, text: string) {
    setRows((r) => r?.filter((x) => x.id !== id) ?? null);
    setNotice(text);
    onChanged();
  }

  return (
    <section className="mb-14">
      <h2 className="headline mb-2 text-3xl">Member listings.</h2>
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-ink-soft">
        Items your members want to sell. Nothing goes live until you check it and press Publish. It then shows
        under Daily Listings with the price and the seller&apos;s name and city.
      </p>

      <AccessSetting sb={sb} />

      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Which listings">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={v.id === view.id}
            onClick={() => {
              if (v.id === view.id) return;
              setRows(null);
              setNotice(null);
              setViewId(v.id);
            }}
            className={`${mono} px-4 py-2.5 font-semibold transition-colors duration-200 ease-out ${
              v.id === view.id
                ? "bg-ink text-chalk"
                : "border border-line text-ink-soft hover:border-ink hover:text-ink"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className={`${alertBox} mb-6`}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-6 border border-line bg-chalk px-4 py-3 text-sm">
          {notice}
        </p>
      )}

      {!rows ? (
        <RowsSkeleton />
      ) : rows.length === 0 ? (
        !error && (
          <p className="border border-line bg-chalk px-6 py-12 text-center text-sm text-ink-soft">{view.empty}</p>
        )
      ) : (
        <div className="flex flex-col gap-6">
          {rows.map((r) => (
            <Item
              // A changed listing is a new review: ticks do not carry over.
              key={`${r.id}-${r.revision}-${r.status}`}
              sb={sb}
              row={r}
              links={links}
              accessToken={session.access_token}
              onDone={finished}
            />
          ))}
          {more && (
            <div className="text-center">
              <button type="button" onClick={() => load(rows.length)} className={btnLine}>
                Show more
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ---------- who may list ---------- */

/* Only an approved account can sign in at all (migration 33), so the old
   "anyone with an account" choice is the same thing as approved members and
   is shown as that. */
const ACCESS = [
  { value: "members", label: "Approved members" },
  { value: "closed", label: "Nobody (closed for now)" },
];

function AccessSetting({ sb }: { sb: SupabaseClient }) {
  const [value, setValue] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  useEffect(() => {
    let live = true;
    sb.from("site_settings")
      .select("listings_access")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (!live || !data) return;
        const saved = (data as { listings_access: string }).listings_access;
        setValue(saved === "accounts" ? "members" : saved);
      });
    return () => {
      live = false;
    };
  }, [sb]);

  async function save(next: string) {
    const before = value;
    setValue(next);
    setState("saving");
    // Reading the row back is the proof it was saved: a refused update is not
    // an error to the API, it just changes nothing.
    const { data } = await sb
      .from("site_settings")
      .update({ listings_access: next })
      .eq("id", 1)
      .select("listings_access")
      .maybeSingle();
    if (data) setState("saved");
    else {
      setValue(before);
      setState("failed");
    }
  }

  if (value === null) return null;
  return (
    <div className="mb-8 flex flex-wrap items-end gap-x-4 gap-y-2">
      <div className="w-full sm:w-72">
        <label htmlFor="listings-access" className={label}>
          Who can sell items
        </label>
        <select
          id="listings-access"
          value={value}
          disabled={state === "saving"}
          onChange={(e) => save(e.target.value)}
          className={`${field} border-line`}
        >
          {ACCESS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
      </div>
      <p role="status" className="pb-3 text-sm text-ink-soft">
        {state === "saving" ? "Saving…" : state === "saved" ? "Saved." : state === "failed" ? "Could not save. Try again." : ""}
      </p>
    </div>
  );
}

/* ---------- one item ---------- */

function Item({
  sb,
  row,
  links,
  accessToken,
  onDone,
}: {
  sb: SupabaseClient;
  row: Row;
  links: Record<string, string>;
  accessToken: string;
  onDone: (id: string, text: string) => void;
}) {
  const d = row.member_listing_private;
  const photos = d?.upload_photos ?? [];
  const [checks, setChecks] = useState<ReviewChecks>({ condition: false, genuine: false, details: false });
  const [asking, setAsking] = useState<"needs_info" | "rejected" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canPublish = ["submitted", "needs_info", "rejected"].includes(row.status);
  const allChecked = checks.condition && checks.genuine && checks.details;

  async function act(action: ReviewAction, working: string, finished: string) {
    if (busy) return;
    setBusy(working);
    setError(null);

    let fresh: string[] = [];
    if (action === "published") {
      const made = await publishPhotos(sb, row.id, photos).catch(
        () => ({ photos: null, error: "The photos could not be published. Please try again." }) as const,
      );
      if (made.error !== null) {
        setBusy(null);
        setError(made.error);
        return;
      }
      fresh = made.photos;
    }

    const res = await reviewListing(sb, {
      id: row.id,
      revision: row.revision,
      action,
      note,
      checks,
      photos: fresh,
    });
    if (!res.ok) {
      // Not published after all, so nothing may stay in the public bucket.
      void removeFiles(sb, PHOTO_BUCKET, fresh);
      setBusy(null);
      setError(res.error);
      return;
    }
    announceListingEvent(accessToken, res.eventId);
    void removeFiles(sb, PHOTO_BUCKET, res.removePhotos);
    onDone(row.id, finished);
  }

  async function openProof(path: string) {
    /* Opened before the link is ready: a browser blocks a window that opens
       after waiting. A PDF comes as a download, never shown in a page. */
    const pdf = path.endsWith(".pdf");
    const tab = pdf ? null : window.open("", "_blank");
    const { data } = await sb.storage
      .from(UPLOAD_BUCKET)
      .createSignedUrl(path, 120, pdf ? { download: true } : undefined);
    if (!data) {
      tab?.close();
      setError("That file could not be opened.");
    } else if (tab) {
      tab.opener = null;
      tab.location.href = data.signedUrl;
    } else {
      window.location.assign(data.signedUrl);
    }
  }

  const facts = [
    ["Category", listingCategory(row.category)],
    ["Brand", row.brand],
    ["Model", row.model],
    ["Size", row.size],
    ["Year", row.year ? String(row.year) : ""],
    ["Condition", conditionLabel(row.condition)],
    ["Used", row.usage],
  ].filter(([, v]) => v);

  return (
    <article className="border border-line bg-chalk">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-5">
        <div className="min-w-0">
          <p className="break-words font-display text-2xl font-bold uppercase leading-tight tracking-wide">
            {row.title}
          </p>
          <p className="text-sm text-ink-soft">
            Sent {when(row.submitted_at)}
            {row.revision > 1 ? ` · version ${row.revision}` : ""}
            {["sold", "rejected", "withdrawn"].includes(row.status)
              ? ` · ${{ sold: "Sold", rejected: "Declined", withdrawn: "Withdrawn by the seller" }[row.status as "sold"]}`
              : ""}
          </p>
        </div>
        <p className="font-display text-2xl font-bold tracking-wide">{listingPrice(row.price)}</p>
      </header>

      <div className="grid gap-6 p-5 lg:grid-cols-2">
        <div>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((p, i) => (
              <li key={p} className={i === 0 ? "col-span-3 sm:col-span-4" : ""}>
                <a
                  href={links[p] || undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open photo ${i + 1} full size`}
                  className={`relative block overflow-clip border border-line bg-white hover:border-ink ${i === 0 ? "aspect-[4/3]" : "aspect-square"}`}
                >
                  {links[p] && (
                    // A short-lived link to a private file; the optimiser cannot read it.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={links[p]} alt={`Photo ${i + 1}`} loading="lazy" className="absolute inset-0 size-full object-contain" />
                  )}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex min-w-0 flex-col gap-5 text-sm">
          <dl>
            {facts.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3 border-b border-line py-1.5">
                <dt className="text-ink-soft">{k}</dt>
                <dd className="break-words">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="whitespace-pre-line break-words leading-relaxed">{row.description}</p>

          <div className="border-l-2 border-ink pl-4">
            <p className={`${label} !mb-2`}>Proof it is genuine · only you see this</p>
            {d?.serial_number && <p className="break-words">Serial number: {d.serial_number}</p>}
            {d?.proof_note && <p className="whitespace-pre-line break-words">{d.proof_note}</p>}
            {!!d?.proof_files.length && (
              <div className="mt-2 flex flex-wrap gap-2">
                {d.proof_files.map((p, i) => (
                  <button key={p} type="button" onClick={() => openProof(p)} className={`${btnLine} !px-3 !py-2`}>
                    {p.endsWith(".pdf") ? `Download PDF ${i + 1}` : `Open proof ${i + 1}`}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className={`${label} !mb-1`}>Seller</p>
            <p className="break-words">
              {row.seller_name} · {row.seller_city}
            </p>
            <p className="break-words">
              {d?.phone && (
                <a href={`tel:${d.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-4">
                  {d.phone}
                </a>
              )}
              {d?.whatsapp ? " (WhatsApp)" : ""}
              {row.seller ? ` · ${row.seller.email}` : ""}
            </p>
            {row.seller && (
              <p className="text-ink-soft">
                Account: {row.seller.full_name || "no name"},{" "}
                {row.seller.status === "active" ? "approved member" : "not an approved member"}
              </p>
            )}
          </div>

          {d?.review_note && (
            <div>
              <p className={`${label} !mb-1`}>Your last message to the seller</p>
              <p className="whitespace-pre-line break-words">{d.review_note}</p>
            </div>
          )}
          <History sb={sb} id={row.id} />
        </div>
      </div>

      {row.status !== "withdrawn" && (
        <footer className="flex flex-col gap-4 border-t border-line p-5">
          {canPublish && !asking && (
            <fieldset className="flex flex-col gap-2">
              <legend className={label}>Tick all three to publish</legend>
              {CHECKS.map((c) => (
                <label key={c.key} className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={checks[c.key]}
                    onChange={(e) => setChecks((x) => ({ ...x, [c.key]: e.target.checked }))}
                    className="mt-0.5 size-4 shrink-0 accent-black"
                  />
                  {c.text}
                </label>
              ))}
            </fieldset>
          )}

          {asking && (
            <div>
              <label htmlFor={`note-${row.id}`} className={label}>
                {asking === "needs_info"
                  ? "What do you need from the seller?"
                  : "Why are you declining it?"}{" "}
                They get this by email.
              </label>
              <textarea
                id={`note-${row.id}`}
                rows={3}
                maxLength={1000}
                autoFocus
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  asking === "needs_info"
                    ? "e.g. Please add a photo of the serial number in part 3, where only we can see it."
                    : "e.g. We could not confirm this is a genuine frame."
                }
                className={`${field} border-line`}
              />
            </div>
          )}

          {error && (
            <p role="alert" className={alertBox}>
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            {asking ? (
              <>
                <button
                  type="button"
                  disabled={!!busy || note.trim().length < 5}
                  onClick={() =>
                    asking === "needs_info"
                      ? act("needs_info", "Sending…", `Asked ${row.seller_name} for more on "${row.title}".`)
                      : act("rejected", "Sending…", `Declined "${row.title}". ${row.seller_name} has been told why.`)
                  }
                  className={btnDark}
                >
                  {busy ?? (asking === "needs_info" ? "Send to the seller" : "Decline the item")}
                </button>
                <button type="button" disabled={!!busy} onClick={() => setAsking(null)} className={btnQuiet}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                {canPublish && (
                  <button
                    type="button"
                    disabled={!!busy || !allChecked}
                    onClick={() => act("published", "Publishing…", `"${row.title}" is live under Daily Listings.`)}
                    className={btnDark}
                  >
                    {busy ?? "Publish"}
                  </button>
                )}
                {row.status === "published" && (
                  <>
                    <a
                      href={`/daily-listings/${row.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={btnLine}
                    >
                      View on the site
                    </a>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => act("sold", "Saving…", `"${row.title}" is marked as sold.`)}
                      className={btnLine}
                    >
                      {busy ?? "Mark as sold"}
                    </button>
                  </>
                )}
                {row.status === "sold" && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => act("relisted", "Saving…", `"${row.title}" is back on sale.`)}
                    className={btnLine}
                  >
                    {busy ?? "Put it back on sale"}
                  </button>
                )}
                {["submitted", "published"].includes(row.status) && (
                  <button type="button" disabled={!!busy} onClick={() => setAsking("needs_info")} className={btnLine}>
                    Ask for more
                  </button>
                )}
                {["submitted", "needs_info", "published"].includes(row.status) && (
                  <button type="button" disabled={!!busy} onClick={() => setAsking("rejected")} className={btnQuiet}>
                    {row.status === "published" ? "Take it down" : "Decline"}
                  </button>
                )}
              </>
            )}
          </div>
        </footer>
      )}
    </article>
  );
}

/* Read only when somebody opens it. */
function History({ sb, id }: { sb: SupabaseClient; id: string }) {
  const [events, setEvents] = useState<Event[] | null>(null);
  return (
    <details
      onToggle={async (e) => {
        if (!e.currentTarget.open || events) return;
        const { data } = await sb
          .from("member_listing_events")
          .select("id,actor_role,action,note,created_at")
          .eq("listing_id", id)
          .order("id", { ascending: false })
          .limit(50);
        setEvents((data as Event[]) ?? []);
      }}
    >
      <summary className={`${label} cursor-pointer`}>Show history</summary>
      <ul className="flex flex-col gap-2">
        {events === null ? (
          <li className="text-ink-soft">Loading…</li>
        ) : (
          events.map((e) => (
            <li key={e.id}>
              <span className="text-ink-soft">{when(e.created_at)}</span>{" "}
              {e.action === "sold" ? `Marked as sold by the ${e.actor_role === "admin" ? "club" : "seller"}` : (ACTION_TEXT[e.action] ?? e.action)}
              {e.note && <span className="block break-words border-l border-line pl-3">{e.note}</span>}
            </li>
          ))
        )}
      </ul>
    </details>
  );
}
