/* ============================================================
   MR.RIDER · Member listings (migration 30)

   Riders list their own items; the club checks each one and only then
   does it show under Daily Listings with its price and the seller's
   details. Shared by the sell form, My listings, the public pages and
   /admin → Listings.

   The database has the last word on everything here. It checks every
   field again inside submit_member_listing(); the checks below exist so
   the rider finds out next to the box that needs fixing.
   ============================================================ */

import type { SupabaseClient } from "@supabase/supabase-js";
import { categoryName } from "@/lib/taxonomy";

export const UPLOAD_BUCKET = "listing-uploads"; // private
export const PHOTO_BUCKET = "listing-photos"; // public, approved photos only

export const MAX_PHOTOS = 8;
export const MAX_PROOF = 4;

export type ListingStatus =
  | "submitted"
  | "needs_info"
  | "published"
  | "rejected"
  | "sold"
  | "withdrawn";

export type ListingCondition = "new" | "like-new" | "good" | "fair";

export const CONDITIONS: { value: ListingCondition; label: string; hint: string }[] = [
  { value: "new", label: "New", hint: "Never used" },
  { value: "like-new", label: "Like new", hint: "Used a little, no marks" },
  { value: "good", label: "Good", hint: "Used, light marks, works perfectly" },
  { value: "fair", label: "Fair", hint: "Clear wear, still works" },
];

export const conditionLabel = (value: string): string =>
  CONDITIONS.find((c) => c.value === value)?.label ?? value;

/** Anything outside the shop's own aisles. Stored as null. */
export const OTHER_CATEGORY = "Other";
export const listingCategory = (slug: string | null): string =>
  slug ? categoryName(slug) : OTHER_CATEGORY;

/** What a visitor may see. Matches the columns migration 30 grants to anon:
    asking for any other one is refused by the database. */
export type PublicListing = {
  id: string;
  status: ListingStatus;
  title: string;
  category: string | null;
  brand: string;
  model: string;
  size: string;
  year: number | null;
  condition: ListingCondition;
  usage: string;
  description: string;
  price: number;
  photos: string[];
  seller_name: string;
  seller_city: string;
  published_at: string | null;
};

/** The part of it a card needs. */
export type ListingCardData = Pick<
  PublicListing,
  "id" | "title" | "category" | "condition" | "price" | "photos" | "seller_name" | "seller_city" | "published_at"
>;

export const LISTING_CARD_COLUMNS =
  "id,title,category,condition,price,photos,seller_name,seller_city,published_at";
export const LISTING_COLUMNS = `${LISTING_CARD_COLUMNS},status,brand,model,size,year,usage,description`;

/** Cards per page on Daily Listings. */
export const LISTINGS_PAGE = 12;

export type PrivateDetails = {
  phone: string;
  whatsapp: boolean;
  upload_photos: string[];
  proof_files: string[];
  serial_number: string;
  proof_note: string;
  review_note: string;
};

/** "LKR 450,000". The code, not "Rs", which several currencies share. */
export const listingPrice = (price: number): string =>
  `LKR ${Number(price).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** Public URL of an approved photo. */
export function listingPhotoUrl(path: string | undefined): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!path || !base) return "";
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isListingId = (id: string): boolean => UUID.test(id);

/* ---------- submitting ---------- */

export type ListingInput = {
  title: string;
  category: string;
  brand: string;
  model: string;
  size: string;
  year: string;
  condition: string;
  usage: string;
  description: string;
  price: string;
  seller_name: string;
  seller_city: string;
  phone: string;
  whatsapp: boolean;
  serial_number: string;
  proof_note: string;
  photos: string[];
  proof_files: string[];
  agree: boolean;
};

export type ListingErrors = Partial<Record<keyof ListingInput, string>>;

/** "LKR 450,000/-" → "450000". Commas and a currency in front are how
    people write a price; a second dot or a minus is not. */
export const cleanPrice = (raw: string): string =>
  raw.replace(/^\s*(lkr|rs\.?)\s*/i, "").replace(/\/?-\s*$/, "").replace(/[,\s]/g, "");

export function validateListing(v: ListingInput): ListingErrors {
  const e: ListingErrors = {};
  const len = (s: string) => s.trim().length;

  if (v.photos.length < 1) e.photos = "Add at least one photo";
  if (len(v.title) < 3 || len(v.title) > 100) e.title = "3 to 100 characters";
  if (!CONDITIONS.some((c) => c.value === v.condition)) e.condition = "Pick the condition";
  if (v.year.trim()) {
    const y = Number(v.year);
    if (!/^\d{4}$/.test(v.year.trim()) || y < 1950 || y > new Date().getFullYear() + 1) {
      e.year = "Four digits, e.g. 2023";
    }
  }
  if (len(v.description) < 20) e.description = "At least 20 characters, so a buyer knows what they are getting";
  else if (len(v.description) > 4000) e.description = "Keep it under 4,000 characters";

  const price = cleanPrice(v.price);
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(price) || Number(price) <= 0 || Number(price) > 100_000_000) {
    e.price = "The price in rupees, e.g. 450000";
  }
  if (v.proof_files.length === 0 && !v.serial_number.trim() && len(v.proof_note) < 10) {
    e.proof_files = "Add a receipt, a serial number, or a line on where you bought it";
  }
  if (len(v.seller_name) < 2) e.seller_name = "The name buyers will see";
  if (len(v.seller_city) < 2) e.seller_city = "City or town";
  if (!/^\+?[0-9][0-9 ()-]{6,19}$/.test(v.phone.trim())) e.phone = "A valid phone number";
  if (!v.agree) e.agree = "Tick to confirm before sending";
  return e;
}

export type ListingResult =
  | { ok: true; id: string; eventId: number; removePhotos: string[] }
  | { ok: false; error: string };

/* The functions raise sentences written for the person reading them
   (P0001, and 42501 for "admins only"). Anything else is a fault of ours
   and its wording would mean nothing to them. */
export function listingError(err: { code?: string; message?: string } | null): string {
  if (err?.message && (err.code === "P0001" || err.code === "42501")) return err.message;
  if (err?.code === "PGRST202" || err?.code === "42P01") {
    return "Listings are not switched on yet. Run migration 30 in Supabase.";
  }
  return "Something went wrong on our side. Please try again in a minute.";
}

function toResult(
  data: unknown,
  error: { code?: string; message?: string } | null,
): ListingResult {
  const d = data as { id?: string; event_id?: number; remove_photos?: string[] } | null;
  if (error || !d?.id || d.event_id == null) return { ok: false, error: listingError(error) };
  return { ok: true, id: d.id, eventId: d.event_id, removePhotos: d.remove_photos ?? [] };
}

export async function submitListing(
  sb: SupabaseClient,
  input: ListingInput,
  id: string | null,
): Promise<ListingResult> {
  const { data, error } = await sb.rpc("submit_member_listing", {
    p_listing: id,
    p: { ...input, price: cleanPrice(input.price) },
  });
  return toResult(data, error);
}

export async function closeListing(
  sb: SupabaseClient,
  id: string,
  action: "sold" | "withdrawn",
): Promise<ListingResult> {
  const { data, error } = await sb.rpc("close_my_listing", { p_listing: id, p_action: action });
  return toResult(data, error);
}

export type ReviewAction = "published" | "needs_info" | "rejected" | "sold" | "relisted";
export type ReviewChecks = { condition: boolean; genuine: boolean; details: boolean };

export async function reviewListing(
  sb: SupabaseClient,
  opts: {
    id: string;
    revision: number;
    action: ReviewAction;
    note?: string;
    checks?: ReviewChecks;
    photos?: string[];
  },
): Promise<ListingResult> {
  const { data, error } = await sb.rpc("review_member_listing", {
    p_listing: opts.id,
    p_revision: opts.revision,
    p_action: opts.action,
    p_note: opts.note ?? "",
    p_checks: opts.checks ?? {},
    p_photos: opts.photos ?? [],
  });
  return toResult(data, error);
}

/** After any step: send its email and refresh the public pages. Not waited
    for, and never an error to the person: the step itself is already saved.
    `keepalive` lets it finish if they close the tab straight away. */
export function announceListingEvent(accessToken: string, eventId: number): void {
  void fetch("/api/listings/notify", {
    method: "POST",
    keepalive: true,
    signal: AbortSignal.timeout(15_000),
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ eventId }),
  }).catch(() => {});
}

/** wa.me link to the seller, or "" when the number cannot be dialled from
    abroad. Local numbers (077…) become Sri Lankan international ones. */
export function sellerWhatsapp(phone: string, title: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `94${digits.slice(1)}`;
  if (digits.length < 9) return "";
  const text = `Hi, I saw your listing on MR.RIDER: ${title}. Is it still available?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
