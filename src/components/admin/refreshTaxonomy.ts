import type { SupabaseClient } from "@supabase/supabase-js";
import { applyTaxonomy, type BrandRow, type CategoryRow } from "@/lib/taxonomy";

/** Re-read the brand and category lists and lay them over this browser's
    copy, so the Products tab's Brand, Category and Product type menus offer
    what was just added in the Brands or Categories tab — no reload needed. */
export async function refreshTaxonomy(sb: SupabaseClient): Promise<void> {
  const [brands, categories] = await Promise.all([
    sb.from("brands").select("slug,name,categories,in_directory,house").order("name"),
    sb.from("categories").select("slug,name,blurb,sort_order,in_menu,types").order("sort_order"),
  ]);
  applyTaxonomy({
    brands: brands.error ? null : (brands.data as BrandRow[]),
    categories: categories.error ? null : (categories.data as CategoryRow[]),
  });
}
