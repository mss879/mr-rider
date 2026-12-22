import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ProductDescription from "@/components/ProductDescription";
import ProductGallery from "@/components/ProductGallery";
import SizePicker from "@/components/SizePicker";
import InquiryNotice from "@/components/inquiry/InquiryNotice";
import RequestInquiryButton from "@/components/inquiry/RequestInquiryButton";
import { getProduct, getProductPreview } from "@/lib/db";
import { isLinkPreviewApp, shareImage } from "@/lib/linkPreview";
import { MEMBER_COOKIE, isApprovedMember, memberGateOn } from "@/lib/memberGate";
import { SITE_NAME } from "@/lib/site";
import { brandName, categoryName, subcategoryName } from "@/lib/taxonomy";

/* One product, whole: every photo and the description. The grids only carry
   the first two photos and no copy, so until this page existed nothing the
   admin wrote in Description, and no photo past the second, reached the site.

   Rendered per request, not cached: when the club saves a product in /admin
   and opens it here, they should see what they just saved.

   Members only. The grids are open to anyone, but a product's own page opens
   only for a rider signed in to an account the club has approved. Everyone
   else is sent to ask for an account, and comes back here once they are
   approved and signed in. The check is made here on the server, before the
   product is read, so its description, sizes and stock never reach a
   visitor's browser.

   The one thing anyone gets is the card a shared link shows in a chat: name,
   brand, type and first photo, which the open grids show anyway. */

type Params = Promise<{ id: string }>;

/** True for an approved, signed-in rider (see src/lib/memberGate.ts). */
async function mayOpen(): Promise<boolean> {
  if (!memberGateOn()) return true;
  const jar = await cookies();
  return isApprovedMember(jar.get(MEMBER_COOKIE)?.value);
}

/* The same for everyone, approved or not: this is what WhatsApp and the rest
   read to draw the card (src/lib/linkPreview.ts). */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const p = await getProductPreview(decodeURIComponent((await params).id));
  if (!p) return { title: "Not found", robots: { index: false, follow: true } };
  const type = subcategoryName(p.subcategory) || categoryName(p.category);
  const description = `${brandName(p.brand)} · ${type}. For ${SITE_NAME} members: sign in or request an account to see it and ask the club about it.`;
  const path = `/shop/${encodeURIComponent(p.id)}`;
  const images = [shareImage(p)];
  return {
    title: p.name,
    description,
    alternates: { canonical: path },
    // Search engines would only find the account page behind this address.
    robots: memberGateOn() ? { index: false, follow: false } : undefined,
    // Written out whole: a page's openGraph and twitter replace the layout's.
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_LK",
      url: path,
      title: p.name,
      description,
      images,
    },
    twitter: { card: "summary_large_image", title: p.name, description, images },
  };
}

/** What a chat app's link reader gets in place of the redirect to /account.
    Nobody normally sees it, but it works if someone does. */
function MembersOnly({ accountHref }: { accountHref: string }) {
  return (
    <section className="mx-auto flex max-w-7xl flex-col items-start gap-4 px-6 py-16">
      <h1 className="font-display text-3xl font-bold uppercase leading-tight tracking-wide md:text-4xl">
        Members only
      </h1>
      <p className="text-sm text-ink-soft">Sign in or request an account to see this product.</p>
      <Link
        href={accountHref}
        className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] underline decoration-2 underline-offset-4"
      >
        Go to account →
      </Link>
    </section>
  );
}

export default async function ProductPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!(await mayOpen())) {
    const back = `/shop/${encodeURIComponent(decodeURIComponent(id))}`;
    const accountHref = `/account?mode=signup&next=${encodeURIComponent(back)}`;
    if (isLinkPreviewApp((await headers()).get("user-agent"))) {
      return <MembersOnly accountHref={accountHref} />;
    }
    redirect(accountHref);
  }
  const p = await getProduct(decodeURIComponent(id));
  if (!p) notFound();

  const typeLabel = subcategoryName(p.subcategory) || categoryName(p.category);
  const inquiryProduct = {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    subcategory: p.subcategory,
    image: p.images?.[0],
  };
  const aisleHref = p.subcategory
    ? `/shop?cat=${p.category}&sub=${p.subcategory}`
    : `/shop?cat=${p.category}`;

  return (
    <>
      <InquiryNotice />
      <section className="mx-auto max-w-7xl px-6 py-8 md:py-12">
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap gap-x-2 gap-y-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft"
        >
          <Link href="/shop" className="hover:text-ink">
            Shop
          </Link>
          <span aria-hidden>/</span>
          <Link href={`/shop?cat=${p.category}`} className="hover:text-ink">
            {categoryName(p.category)}
          </Link>
          {p.subcategory && (
            <>
              <span aria-hidden>/</span>
              <Link href={aisleHref} className="hover:text-ink">
                {typeLabel}
              </Link>
            </>
          )}
        </nav>

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
          <ProductGallery images={p.images ?? []} name={p.name} fallbackLabel={typeLabel} />

          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-soft">
                {brandName(p.brand)}
              </span>
              <h1 className="font-display text-3xl font-bold uppercase leading-tight tracking-wide md:text-4xl">
                {p.name}
              </h1>
              <div className="mt-1 flex flex-wrap gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
                <span className="border border-line px-2 py-1">{typeLabel}</span>
                <span className="border border-line px-2 py-1">
                  {p.condition === "pre-owned" ? "Pre-owned" : "New"}
                </span>
                {p.salePercent ? (
                  <span className="bg-ink px-2 py-1 text-chalk">{p.salePercent}% off</span>
                ) : null}
                {p.clearance && <span className="bg-ink px-2 py-1 text-chalk">Clearance</span>}
                <span className="border border-line px-2 py-1">
                  {p.stock > 0
                    ? p.stock <= 5
                      ? `${p.stock} left`
                      : "In stock"
                    : "Out of stock"}
                </span>
              </div>
            </div>

            {p.variants?.length ? (
              <SizePicker product={inquiryProduct} variants={p.variants} />
            ) : (
              <div className="max-w-sm">
                <RequestInquiryButton product={inquiryProduct} />
              </div>
            )}

            {p.description ? (
              <div className="border-t border-line pt-6">
                <ProductDescription text={p.description} />
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </>
  );
}
