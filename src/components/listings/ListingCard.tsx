import Image from "next/image";
import Link from "next/link";
import Ph from "@/components/Ph";
import {
  conditionLabel,
  listingCategory,
  listingPhotoUrl,
  listingPrice,
  type ListingCardData,
} from "@/lib/listings";

/* A member's item on Daily Listings. Built like ProductCard so the two sit
   together, with the things club stock does not have: a price, a seller and
   the Verified badge. */

const SIZES = "(min-width: 1280px) 400px, (min-width: 1024px) 31vw, (min-width: 640px) 45vw, 92vw";

export default function ListingCard({ item }: { item: ListingCardData }) {
  const photo = listingPhotoUrl(item.photos[0]);
  const category = listingCategory(item.category);
  return (
    <article className="group relative flex flex-col border border-line bg-chalk transition-all duration-200 ease-out focus-within:border-ink hover:-translate-y-1 hover:border-ink">
      <div className="relative aspect-[4/3] overflow-clip bg-white">
        {photo ? (
          // `contain` for the same reason as ProductCard: cropping a seller's
          // photo crops the bike.
          <Image src={photo} alt="" fill sizes={SIZES} className="object-contain" />
        ) : (
          <Ph label={category} className="absolute inset-0" />
        )}
        <span className="absolute left-0 top-3 bg-ink px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.12em] text-chalk">
          VERIFIED
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 border-t border-line p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
          {category} · {conditionLabel(item.condition)}
        </p>
        <h3 className="font-display text-xl font-bold uppercase leading-tight tracking-wide">
          {/* Stretched over the card: one link, one tab stop, a big target. */}
          <Link href={`/daily-listings/${item.id}`} className="after:absolute after:inset-0">
            <span className="line-clamp-2 break-words">{item.title}</span>
          </Link>
        </h3>
        <p className="mt-auto pt-2 font-display text-2xl font-bold tracking-wide">{listingPrice(item.price)}</p>
        <p className="truncate text-sm text-ink-soft">
          {item.seller_name} · {item.seller_city}
        </p>
      </div>
    </article>
  );
}
