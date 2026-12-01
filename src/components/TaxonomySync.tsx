"use client";

import { applyTaxonomy, type TaxonomyRows } from "@/lib/taxonomy";

/* Carries the club's brand and category lists (public.brands and
   public.categories, edited from /admin) into the browser. The server laid
   the same rows over lib/taxonomy before it rendered; this does it for the
   browser's copy of that module, during render and before any child, so
   every brand and category on screen — product cards, the menu, the shop
   rail, the admin's pick-lists — matches what the server sent. Idempotent. */
export default function TaxonomySync({
  rows,
  children,
}: {
  rows: TaxonomyRows | null;
  children: React.ReactNode;
}) {
  applyTaxonomy(rows);
  return <>{children}</>;
}
