"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import AdminCrud, { type FieldDef, type RowData, type SortOption } from "./AdminCrud";
import { categorySlug, subcategoriesOf } from "@/lib/taxonomy";
import { refreshTaxonomy } from "./refreshTaxonomy";

/* Categories — public.categories (migration 27). The club adds a category
   here, with its product types, before filing products under it, and takes
   one off the menu by unticking "Show in the menu".

   A category's id (its slug) is made from the name when it is first saved
   and never changes after: shop links and every product in it point at it.

   The fifteen categories the site launched with have their product types
   and menu columns in the code (types = null). They can be renamed, moved
   and hidden here, not deleted. One made here lists its own product types,
   one per line; the database turns each into a product type the Products
   tab offers, and refuses to drop one that still has products. */

type TypeEntry = { slug?: string; name?: string } | string;

const typeNames = (v: unknown): string[] =>
  Array.isArray(v)
    ? (v as TypeEntry[])
        .map((t) => (typeof t === "string" ? t : String(t?.name ?? "")))
        .filter(Boolean)
    : [];

const fields: FieldDef[] = [
  {
    key: "name",
    label: "Category name",
    type: "text",
    required: true,
    placeholder: "e.g. Gravel Bikes",
  },
  {
    key: "blurb",
    label: "Short description",
    type: "text",
    placeholder: "e.g. Drop bars, wide tyres, any surface",
    hint: "One line, shown under the name on the homepage and in the menu.",
  },
  {
    key: "types",
    label: "Product types",
    type: "textarea",
    rows: 5,
    placeholder: "Gravel Bikes\nGravel Framesets",
    // Only categories made here have their own list; the original fifteen
    // keep theirs in the code.
    showIf: (r) => r.types != null,
    toEdit: (v) => (v == null ? null : typeNames(v).join("\n")),
    hint: "One per line. These are what you pick under “Product type” when adding a product. Leave it empty to use the category name.",
  },
  {
    key: "sort_order",
    label: "Position in the menu",
    type: "number",
    step: "1",
    placeholder: "Leave empty to add it at the end",
    hint: "1 = first. The categories from that position on move down one place.",
  },
  {
    key: "in_menu",
    label: "Show in the menu",
    type: "checkbox",
    hint: "Untick to take this category off the menu, the footer and the homepage. Its products are not touched. Tick it again to bring it back.",
  },
];

const SORTS: SortOption[] = [
  { value: "menu", label: "Menu order", column: "sort_order", ascending: true },
  { value: "name", label: "Name · A–Z", column: "name", ascending: true },
];

export default function AdminCategories({ sb }: { sb: SupabaseClient }) {
  return (
    <AdminCrud
      sb={sb}
      table="categories"
      idColumn="slug"
      title="Categories."
      blurb="the shop menu, the footer, the homepage and the Category menu on every product"
      fields={fields}
      searchColumns={["name", "slug"]}
      sortOptions={SORTS}
      pageSize={50}
      newRow={() => ({
        slug: "",
        name: "",
        blurb: "",
        types: "",
        sort_order: "",
        in_menu: true,
      })}
      prepareSave={async (payload, isNew) => {
        const name = String(payload.name ?? "").trim();
        const out: RowData = { ...payload, name };

        // The textarea's lines become the list the database files as product types.
        if ("types" in out) {
          out.types = String(out.types ?? "")
            .split(/\r?\n/)
            .map((t) => t.trim())
            .filter(Boolean);
        }
        if (out.sort_order != null) {
          const position = Math.floor(Number(out.sort_order));
          if (!(position >= 1)) return "Position in the menu must be 1 or more";
          out.sort_order = position;
        }

        // The id never changes once a category exists — only the name.
        if (!isNew) return out;

        const slug = categorySlug(name);
        if (!slug) return "Category name needs at least one letter or number";
        const { data } = await sb
          .from("categories")
          .select("slug,name")
          .eq("slug", slug)
          .maybeSingle();
        if (data) {
          return `“${(data as { name: string }).name}” is already in the list — search for it and press Edit instead`;
        }
        return { ...out, slug };
      }}
      friendlyError={(message) =>
        /duplicate key/i.test(message)
          ? "A category with that name is already in the list."
          : /violates foreign key constraint/i.test(message)
            ? "This category still has products. Move them to another category first (Products tab → Edit → Category), then delete it."
            : message
      }
      onChanged={() => refreshTaxonomy(sb)}
      canDelete={(r) => r.types != null}
      summary={(r: RowData) => {
        const custom = Array.isArray(r.types);
        const types = custom
          ? typeNames(r.types)
          : subcategoriesOf(String(r.slug ?? ""), { includeFuture: true }).map((s) => s.name);
        const typeLine =
          types.length === 1
            ? `1 product type: ${types[0]}`
            : `${types.length} product types${custom && types.length ? `: ${types.join(", ")}` : ""}`;
        return {
          title: String(r.name ?? ""),
          meta: [
            r.sort_order != null && r.sort_order !== "" ? `Position ${r.sort_order}` : null,
            typeLine,
            r.in_menu === false ? "hidden from the menu" : null,
          ]
            .filter(Boolean)
            .join(" · "),
          chips: [
            ...(r.in_menu === false ? ["HIDDEN"] : []),
            ...(custom ? ["ADDED HERE"] : []),
          ],
        };
      }}
    />
  );
}
