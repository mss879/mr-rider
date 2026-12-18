"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import FilePicker, { type Slot } from "@/components/listings/FilePicker";
import { FormSkeleton } from "@/components/listings/Skeletons";
import { removeFiles, signUploads, uploadListingPhoto, uploadProofFile } from "@/lib/listingFiles";
import {
  CONDITIONS,
  MAX_PHOTOS,
  MAX_PROOF,
  OTHER_CATEGORY,
  PHOTO_BUCKET,
  UPLOAD_BUCKET,
  announceListingEvent,
  isListingId,
  submitListing,
  validateListing,
  type ListingErrors,
  type ListingInput,
  type ListingStatus,
  type PrivateDetails,
  type PublicListing,
} from "@/lib/listings";
import { getSupabaseBrowser } from "@/lib/supabaseBrowser";
import { allCategories } from "@/lib/taxonomy";
import { useSession } from "@/lib/useSession";
import { alertBox, border, btnDark, btnLine, errText, field, hint, label, legend } from "./styles";

/* Sell an item. New, or — with ?edit=<id> — a listing the rider is changing
   and sending back for review. */

type Saved = PublicListing & { member_listing_private: PrivateDetails | null };

/** What the form opens with. */
type Start = {
  values: Partial<ListingInput>;
  photos: Slot[];
  proof: Slot[];
  status: ListingStatus | null;
  note: string;
};

type Gate =
  | { state: "loading" }
  | { state: "stop"; title: string; text: string; href: string; cta: string }
  | { state: "open"; start: Start };

const slotOf = (path: string, preview: string): Slot => ({
  key: path,
  name: path.endsWith(".pdf") ? "Receipt" : "Photo",
  preview,
  pdf: path.endsWith(".pdf"),
  path,
});

export default function SellForm() {
  const sb = getSupabaseBrowser();
  const { session, ready } = useSession();
  const raw = useSearchParams().get("edit");
  const editId = raw && isListingId(raw) ? raw : null;
  const userId = session?.user.id;
  const [gate, setGate] = useState<Gate>({ state: "loading" });

  useEffect(() => {
    if (!sb || !userId) return;
    let live = true;

    async function open() {
      if (!sb) return;
      const [settings, profile, last, edit] = await Promise.all([
        sb.from("site_settings").select("listings_access").eq("id", 1).maybeSingle(),
        sb.from("profiles").select("full_name,status,is_admin").eq("id", userId).maybeSingle(),
        // Their last listing, so a regular seller does not retype their number.
        sb
          .from("member_listings")
          .select("seller_name,seller_city,member_listing_private(phone,whatsapp)")
          .eq("seller_id", userId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        editId
          ? sb
              .from("member_listings")
              .select(
                "id,status,title,category,brand,model,size,year,condition,usage,description,price,seller_name,seller_city,member_listing_private(phone,whatsapp,upload_photos,proof_files,serial_number,proof_note,review_note)",
              )
              .eq("id", editId)
              .eq("seller_id", userId)
              .maybeSingle()
          : null,
      ]);

      let next: Gate;
      const access = (settings.data as { listings_access?: string } | null)?.listings_access;
      const me = profile.data as { full_name?: string; status?: string; is_admin?: boolean } | null;
      const saved = (edit?.data ?? null) as unknown as Saved | null;
      const reviewing = saved && saved.status !== "withdrawn";

      if (settings.error || last.error) {
        next = {
          state: "stop",
          title: "Not open yet.",
          text: "Selling on MR.RIDER is not available right now. Please try again later.",
          href: "/daily-listings",
          cta: "Daily listings",
        };
      } else if (editId && !saved) {
        next = {
          state: "stop",
          title: "Not found.",
          text: "This listing is not in your account.",
          href: "/my-listings",
          cta: "My listings",
        };
      } else if (saved && ["sold", "rejected"].includes(saved.status)) {
        next = {
          state: "stop",
          title: "This one is closed.",
          text: "A sold or declined listing cannot be changed. List the item again instead.",
          href: "/sell",
          cta: "Start a new listing",
        };
      } else if (access === "closed" && !reviewing) {
        next = {
          state: "stop",
          title: "Back soon.",
          text: "The club is not taking new listings at the moment.",
          href: "/daily-listings",
          cta: "Daily listings",
        };
      } else if (access === "members" && me?.status !== "active" && !me?.is_admin && !reviewing) {
        next = {
          state: "stop",
          title: "Members only.",
          text: "Selling is for members the club has approved. Not a member yet? Apply. Already a member? Ask the club to approve your website account.",
          href: "/apply",
          cta: "Apply for membership",
        };
      } else if (saved) {
        const d = saved.member_listing_private;
        const photos = d?.upload_photos ?? [];
        const proof = d?.proof_files ?? [];
        const urls = await signUploads(sb, [...photos, ...proof]);
        next = {
          state: "open",
          start: {
            values: {
              title: saved.title,
              category: saved.category ?? "",
              brand: saved.brand,
              model: saved.model,
              size: saved.size,
              year: saved.year ? String(saved.year) : "",
              condition: saved.condition,
              usage: saved.usage,
              description: saved.description,
              price: String(saved.price),
              seller_name: saved.seller_name,
              seller_city: saved.seller_city,
              phone: d?.phone,
              whatsapp: d?.whatsapp,
              serial_number: d?.serial_number,
              proof_note: d?.proof_note,
            },
            photos: photos.map((p) => slotOf(p, urls[p] ?? "")),
            proof: proof.map((p) => slotOf(p, urls[p] ?? "")),
            status: saved.status,
            note: d?.review_note ?? "",
          },
        };
      } else {
        const prev = last.data as unknown as Saved | null;
        next = {
          state: "open",
          start: {
            values: {
              seller_name: prev?.seller_name ?? me?.full_name ?? "",
              seller_city: prev?.seller_city ?? "",
              phone: prev?.member_listing_private?.phone ?? "",
              whatsapp: prev?.member_listing_private?.whatsapp ?? true,
            },
            photos: [],
            proof: [],
            status: null,
            note: "",
          },
        };
      }
      if (live) setGate(next);
    }

    open();
    return () => {
      live = false;
    };
  }, [sb, userId, editId]);

  if (!ready || (session && gate.state === "loading")) return <FormSkeleton />;

  if (!sb || !session) {
    const back = editId ? `/sell?edit=${editId}` : "/sell";
    return (
      <Stop
        title="Sign in first."
        text="Approved members can list items here. Sign in to your rider account to start."
        href={`/account?next=${encodeURIComponent(back)}`}
        cta="Sign in / request an account"
      />
    );
  }
  if (gate.state === "stop") return <Stop {...gate} />;
  if (gate.state !== "open") return <FormSkeleton />;

  return (
    <Form
      // A different listing is a different form, never a half-reset one.
      key={editId ?? "new"}
      id={editId}
      start={gate.start}
      userId={session.user.id}
      accessToken={session.access_token}
    />
  );
}

function Stop({ title, text, href, cta }: { title: string; text: string; href: string; cta: string }) {
  return (
    // Tall enough that the footer does not jump up when this replaces the skeleton.
    <div className="mx-auto min-h-[70svh] max-w-md px-6 py-20 text-center">
      <p className="headline mb-3 text-4xl">{title}</p>
      <p className="mb-8 text-sm leading-relaxed text-ink-soft">{text}</p>
      <Link href={href} className={`${btnDark} inline-block`}>
        {cta}
      </Link>
    </div>
  );
}

function Form({
  id,
  start,
  userId,
  accessToken,
}: {
  id: string | null;
  start: Start;
  userId: string;
  accessToken: string;
}) {
  const sb = getSupabaseBrowser();
  const v = start.values;
  const [photos, setPhotos] = useState<Slot[]>(start.photos);
  const [proof, setProof] = useState<Slot[]>(start.proof);
  const [errors, setErrors] = useState<ListingErrors>({});
  const [fileError, setFileError] = useState<{ photos?: string; proof?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // Local previews hold the whole photo in memory until they are released.
  const previews = useRef<Set<string>>(new Set());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const uploading = [...photos, ...proof].some((s) => !s.path);

  /** An error goes as soon as its box is touched, not at the next Send. */
  function clearError(name: string) {
    if (!(name in errors)) return;
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== name)));
  }

  async function add(kind: "photos" | "proof", files: File[]) {
    if (!sb) return;
    const [current, set, max] =
      kind === "photos" ? ([photos, setPhotos, MAX_PHOTOS] as const) : ([proof, setProof, MAX_PROOF] as const);
    const room = max - current.length;
    clearError(kind === "photos" ? "photos" : "proof_files");
    const take = files.slice(0, room);
    setFileError((f) => ({
      ...f,
      [kind]: files.length > room ? `Only the first ${room} were added: ${max} is the most.` : undefined,
    }));
    const slots = take.map((file): Slot => {
      const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      const preview = pdf ? "" : URL.createObjectURL(file);
      if (preview) previews.current.add(preview);
      return { key: crypto.randomUUID(), name: file.name, preview, pdf, path: null };
    });
    set((s) => [...s, ...slots]);

    await Promise.all(
      take.map(async (file, i) => {
        const up = await (kind === "photos" ? uploadListingPhoto : uploadProofFile)(sb, userId, file).catch(
          () => ({ path: null, error: `${file.name}: could not be read.` }) as const,
        );
        if (up.error !== null) {
          setFileError((f) => ({ ...f, [kind]: up.error }));
          set((s) => s.filter((x) => x.key !== slots[i].key));
        } else {
          set((s) => s.map((x) => (x.key === slots[i].key ? { ...x, path: up.path } : x)));
        }
      }),
    );
  }

  function remove(kind: "photos" | "proof", key: string) {
    const [list, set] = kind === "photos" ? [photos, setPhotos] : [proof, setProof];
    const slot = list.find((s) => s.key === key);
    set((s) => s.filter((x) => x.key !== key));
    // A file from the saved listing stays until the change is sent: the rider
    // may still leave without saving. The database would refuse it anyway.
    const saved = [...start.photos, ...start.proof].some((s) => s.key === key);
    if (sb && slot?.path && !saved) void removeFiles(sb, UPLOAD_BUCKET, [slot.path]);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sb || busy || uploading) return;
    const data = new FormData(e.currentTarget);
    const get = (k: string) => String(data.get(k) ?? "");
    const paths = (s: Slot[]) => s.flatMap((x) => (x.path ? [x.path] : []));
    const input: ListingInput = {
      title: get("title"),
      category: get("category"),
      brand: get("brand"),
      model: get("model"),
      size: get("size"),
      year: get("year"),
      condition: get("condition"),
      usage: get("usage"),
      description: get("description"),
      price: get("price"),
      seller_name: get("seller_name"),
      seller_city: get("seller_city"),
      phone: get("phone"),
      whatsapp: data.get("whatsapp") === "on",
      serial_number: get("serial_number"),
      proof_note: get("proof_note"),
      photos: paths(photos),
      proof_files: paths(proof),
      agree: data.get("agree") === "on",
    };

    const found = validateListing(input);
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) {
      // The first one on the page, which is not always the first one checked.
      const first = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-field]")].find(
        (el) => (el.dataset.field ?? "") in found,
      );
      first?.scrollIntoView({ block: "center", behavior: "smooth" });
      first?.querySelector<HTMLElement>("input:not([type=file]), select, textarea, button")?.focus({
        preventScroll: true,
      });
      return;
    }

    setBusy(true);
    const res = await submitListing(sb, input, id);
    if (!res.ok) {
      setBusy(false);
      setProblem(res.error);
      return;
    }
    announceListingEvent(accessToken, res.eventId);
    const kept = new Set([...input.photos, ...input.proof_files]);
    const dropped = paths([...start.photos, ...start.proof]).filter((p) => !kept.has(p));
    void removeFiles(sb, UPLOAD_BUCKET, dropped);
    void removeFiles(sb, PHOTO_BUCKET, res.removePhotos);
    setDone(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <div role="status" className="border border-line bg-chalk px-8 py-16 text-center">
          <p className="headline mb-3 text-4xl">Sent to the club.</p>
          <p className="mx-auto mb-8 max-w-md text-sm leading-relaxed text-ink-soft">
            We check the condition and that it is genuine. You will get an email when it goes live, or if we
            need anything else.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/my-listings" className={btnDark}>
              My listings
            </Link>
            {/* A plain link: a full load gives a clean form. */}
            <a href="/sell" className={btnLine}>
              List another item
            </a>
          </div>
        </div>
      </div>
    );
  }

  const err = (k: keyof ListingInput) =>
    errors[k] ? (
      <span id={`sl-${k}-err`} className={errText}>
        {errors[k]}
      </span>
    ) : null;
  const aria = (k: keyof ListingInput) =>
    errors[k] ? ({ "aria-invalid": true, "aria-describedby": `sl-${k}-err` } as const) : {};
  const text = (k: "title" | "brand" | "model" | "size" | "year" | "usage" | "price" | "seller_name" | "seller_city" | "serial_number") => ({
    id: `sl-${k}`,
    name: k,
    defaultValue: v[k] ?? "",
    className: `${field} ${border(!!errors[k])}`,
    ...aria(k),
  });

  return (
    <form
      onSubmit={onSubmit}
      onChange={(e) => clearError((e.target as unknown as HTMLInputElement).name)}
      noValidate
      className="mx-auto flex max-w-3xl flex-col gap-12 px-6 py-12 md:py-16"
    >
      {start.note && (
        <div className={alertBox}>
          <p className={`${label} !mb-1`}>The club says</p>
          <p className="whitespace-pre-line font-normal">{start.note}</p>
        </div>
      )}
      {start.status === "published" && (
        <p className={alertBox}>
          This item is live. When you send your changes it comes off the site until the club has checked it
          again.
        </p>
      )}

      <fieldset>
        <legend className={legend}>01 · Photos</legend>
        <div data-field="photos">
          <FilePicker
            slots={photos}
            max={MAX_PHOTOS}
            accept="image/*"
            addLabel="Add photos"
            firstIsMain
            onAdd={(f) => add("photos", f)}
            onRemove={(k) => remove("photos", k)}
            onMain={(k) => setPhotos((s) => [...s.filter((x) => x.key === k), ...s.filter((x) => x.key !== k)])}
          />
          {(fileError.photos || errors.photos) && (
            <span role="alert" className={errText}>
              {fileError.photos || errors.photos}
            </span>
          )}
          <p className={hint}>
            Buyers see these. Show the whole item, then every mark, scratch or repair. Keep receipts and serial
            numbers out of them: those go in part 3, where only the club can see them.
          </p>
        </div>
      </fieldset>

      <fieldset>
        <legend className={legend}>02 · The item</legend>
        <div className="flex flex-col gap-5">
          <div data-field="title">
            <label htmlFor="sl-title" className={label}>
              What are you selling?
            </label>
            <input {...text("title")} maxLength={100} placeholder="e.g. Cervélo S5 frameset, 54 cm" />
            {err("title")}
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="sl-category" className={label}>
                Category
              </label>
              <select
                id="sl-category"
                name="category"
                defaultValue={v.category ?? ""}
                className={`${field} border-line`}
              >
                <option value="">{OTHER_CATEGORY}</option>
                {allCategories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div data-field="condition">
              <label htmlFor="sl-condition" className={label}>
                Condition
              </label>
              <select
                id="sl-condition"
                name="condition"
                defaultValue={v.condition ?? ""}
                className={`${field} ${border(!!errors.condition)}`}
                {...aria("condition")}
              >
                <option value="" disabled>
                  Pick one…
                </option>
                {CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}: {c.hint.toLowerCase()}
                  </option>
                ))}
              </select>
              {err("condition")}
            </div>
            <div>
              <label htmlFor="sl-brand" className={label}>
                Brand <span className="normal-case">(optional)</span>
              </label>
              <input {...text("brand")} maxLength={60} placeholder="Cervélo" />
            </div>
            <div>
              <label htmlFor="sl-model" className={label}>
                Model <span className="normal-case">(optional)</span>
              </label>
              <input {...text("model")} maxLength={80} placeholder="S5 Disc" />
            </div>
            <div>
              <label htmlFor="sl-size" className={label}>
                Size <span className="normal-case">(optional)</span>
              </label>
              <input {...text("size")} maxLength={40} placeholder="54, M, 700x28…" />
            </div>
            <div data-field="year">
              <label htmlFor="sl-year" className={label}>
                Year <span className="normal-case">(optional)</span>
              </label>
              <input {...text("year")} inputMode="numeric" maxLength={4} placeholder="2023" />
              {err("year")}
            </div>
          </div>
          <div>
            <label htmlFor="sl-usage" className={label}>
              How much has it been used? <span className="normal-case">(optional)</span>
            </label>
            <input {...text("usage")} maxLength={200} placeholder="Two seasons, about 3,000 km, never crashed" />
          </div>
          <div data-field="description">
            <label htmlFor="sl-description" className={label}>
              Description
            </label>
            <textarea
              id="sl-description"
              name="description"
              rows={7}
              maxLength={4000}
              defaultValue={v.description ?? ""}
              className={`${field} resize-y ${border(!!errors.description)}`}
              placeholder="What's included, what's been replaced, any damage, and why you're selling."
              {...aria("description")}
            />
            {err("description")}
          </div>
          <div data-field="price" className="sm:max-w-xs">
            <label htmlFor="sl-price" className={label}>
              Your price, in rupees (LKR)
            </label>
            <input {...text("price")} inputMode="decimal" maxLength={20} placeholder="450,000" />
            {err("price")}
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend className={legend}>03 · Show it is genuine</legend>
        <div className="flex flex-col gap-5">
          <div data-field="proof_files">
            <p className="mb-4 text-sm leading-relaxed text-ink-soft">
              Private: only the club sees this part, never buyers. Give us at least one: a receipt or invoice, a
              photo of the serial number, or a line on where you bought it.
            </p>
            <FilePicker
              slots={proof}
              max={MAX_PROOF}
              accept="image/*,application/pdf"
              addLabel="Add proof"
              onAdd={(f) => add("proof", f)}
              onRemove={(k) => remove("proof", k)}
            />
            {(fileError.proof || errors.proof_files) && (
              <span role="alert" className={errText}>
                {fileError.proof || errors.proof_files}
              </span>
            )}
          </div>
          <div className="sm:max-w-xs">
            <label htmlFor="sl-serial_number" className={label}>
              Serial number <span className="normal-case">(if it has one)</span>
            </label>
            <input {...text("serial_number")} maxLength={80} autoComplete="off" />
          </div>
          <div>
            <label htmlFor="sl-proof_note" className={label}>
              Where did you get it? <span className="normal-case">(optional)</span>
            </label>
            <textarea
              id="sl-proof_note"
              name="proof_note"
              rows={3}
              maxLength={1000}
              defaultValue={v.proof_note ?? ""}
              className={`${field} resize-y border-line`}
              placeholder="Bought new from … in 2023"
            />
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend className={legend}>04 · Your details</legend>
        <div className="flex flex-col gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div data-field="seller_name">
              <label htmlFor="sl-seller_name" className={label}>
                Your name
              </label>
              <input {...text("seller_name")} maxLength={80} autoComplete="name" />
              {err("seller_name")}
            </div>
            <div data-field="seller_city">
              <label htmlFor="sl-seller_city" className={label}>
                City
              </label>
              <input {...text("seller_city")} maxLength={80} autoComplete="address-level2" placeholder="Colombo" />
              {err("seller_city")}
            </div>
            <div data-field="phone">
              <label htmlFor="sl-phone" className={label}>
                Phone number
              </label>
              <input
                id="sl-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                maxLength={20}
                defaultValue={v.phone ?? ""}
                className={`${field} ${border(!!errors.phone)}`}
                placeholder="+94 77 123 4567"
                {...aria("phone")}
              />
              {err("phone")}
            </div>
            <label className="flex items-center gap-3 self-end py-3 text-sm">
              <input type="checkbox" name="whatsapp" defaultChecked={v.whatsapp ?? true} className="size-4 accent-black" />
              This number is on WhatsApp
            </label>
          </div>
          <p className={`${hint} !mt-0`}>
            Your name and city show on the listing. Your number is only shown to riders who are signed in.
          </p>
          <div data-field="agree">
            <label className="flex items-start gap-3 border border-line bg-chalk p-4 text-sm leading-relaxed">
              <input type="checkbox" name="agree" className="mt-1 size-4 shrink-0 accent-black" {...aria("agree")} />
              <span>
                This item is genuine and mine to sell, what I wrote is true, and I agree to my name, city and
                phone number being shown as described above.
              </span>
            </label>
            {err("agree")}
          </div>
        </div>
      </fieldset>

      <div>
        {problem && (
          <p role="alert" className={`${alertBox} mb-5`}>
            {problem}
          </p>
        )}
        <button type="submit" disabled={busy || uploading} className={`${btnDark} w-full py-4 sm:w-auto sm:px-10`}>
          {uploading ? "Uploading your files…" : busy ? "Sending…" : "Send for approval"}
        </button>
      </div>
    </form>
  );
}
