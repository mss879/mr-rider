import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductGallery from "@/components/ProductGallery";
import SellerContact from "@/components/listings/SellerContact";
import { getMemberListing } from "@/lib/db";
import { conditionLabel, listingCategory, listingPhotoUrl, listingPrice } from "@/lib/listings";

/* One member's item: photos, price, details and the seller.

   Made the first time someone opens it and kept for a minute. Approving,
   selling or taking down an item refreshes it straight away
   (/api/listings/notify). */

export const revalidate = 60;
export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const item = await getMemberListing((await params).id);
  if (!item) return { title: "Not found", robots: { index: false, follow: true } };
  const photo = listingPhotoUrl(item.photos[0]);
  const text = item.description.replace(/\s+/g, " ");
  return {
    title: item.title,
    description: `${listingPrice(item.price)} · ${item.seller_city}. ${
      text.length > 120 ? `${text.slice(0, 117).trimEnd()}…` : text
    }`,
    alternates: { canonical: `/daily-listings/${item.id}` },
    // A sold item has nothing left to find it for.
    robots: item.status === "sold" ? { index: false, follow: true } : undefined,
    openGraph: photo ? { images: [photo] } : undefined,
  };
}

export default async function MemberListingPage({ params }: { params: Params }) {
  const item = await getMemberListing((await params).id);
  if (!item) notFound();

  const sold = item.status === "sold";
  const category = listingCategory(item.category);
  const facts = [
    ["Brand", item.brand],
    ["Model", item.model],
    ["Size", item.size],
    ["Year", item.year ? String(item.year) : ""],
    ["Condition", conditionLabel(item.condition)],
    ["Used", item.usage],
  ].filter(([, value]) => value);

  return (
    <section className="mx-auto max-w-7xl px-6 py-8 md:py-12">
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap gap-x-2 gap-y-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft"
      >
        <Link href="/daily-listings" className="hover:text-ink">
          Daily listings
        </Link>
        <span aria-hidden>/</span>
        <span>{category}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="min-w-0">
          <ProductGallery
            images={item.photos.map(listingPhotoUrl)}
            name={item.title}
            fallbackLabel={category}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <div>
            <div className="mb-3 flex flex-wrap gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
              <span className="bg-ink px-2 py-1 text-chalk">Member listing · Verified</span>
              {sold && <span className="border border-ink px-2 py-1">Sold</span>}
            </div>
            <h1 className="break-words font-display text-3xl font-bold uppercase leading-tight tracking-wide md:text-4xl">
              {item.title}
            </h1>
            <p
              className={`mt-3 font-display text-4xl font-bold tracking-wide ${sold ? "text-ink-soft line-through" : ""}`}
            >
              {listingPrice(item.price)}
            </p>
          </div>

          <div className="border border-ink p-5">
            <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft">Seller</p>
            <p className="break-words font-display text-xl font-bold uppercase tracking-wide">{item.seller_name}</p>
            <p className="mb-4 text-sm text-ink-soft">{item.seller_city}</p>
            {sold ? (
              <Link
                href="/daily-listings"
                className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] underline decoration-2 underline-offset-4"
              >
                This one is sold. See what is for sale →
              </Link>
            ) : (
              <SellerContact id={item.id} title={item.title} />
            )}
          </div>

          <dl className="border-t border-line text-sm">
            {facts.map(([name, value]) => (
              <div key={name} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-b border-line py-2.5">
                <dt className="text-ink-soft">{name}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>

          <p className="whitespace-pre-line break-words text-sm leading-relaxed">{item.description}</p>

          <p className="border-l-2 border-line pl-4 text-xs leading-relaxed text-ink-soft">
            The club checked this item&apos;s condition and proof of authenticity from what the seller sent. You
            deal with the seller directly, so see the item before you pay.
          </p>
        </div>
      </div>
    </section>
  );
}
