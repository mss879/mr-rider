/* ============================================================
   MR.RIDER · Product navigation taxonomy
   Source of truth: "Mr Rider — Recommended Product Category
   Breakdown (Client Approved)" — sheets Hierarchy, Brand
   Placement, Naming Corrections and Developer Notes.

   15 product categories + 2 utility links, 109 product types and
   46 brand menu links. Mountain Bikes, E-Bikes, City & Active Bikes
   and Kids Bikes came with the Specialized import (migration 23).

   Navigation rule: product categories in the main menu; brands
   live in filters, brand landing pages or a "Shop by Brand"
   column.

   Road Bikes and Framesets are TWO separate aisles (client
   change): complete builds and bare frames are different
   purchases, so they get their own menus. Both carry the same
   client-approved bike brand list; a brand link only renders
   where that aisle actually holds stock from it.
   ============================================================ */

export type SectionKind = "product" | "brand" | "future";

/** A section inside a category's menu, e.g. "Drivetrain" or "Shop by Brand". */
export type MenuSection = {
  title: string;
  kind: SectionKind;
  /** Subcategory slugs when kind is product/future, brand slugs when kind is brand. */
  items: string[];
  note?: string;
};

export type Category = {
  slug: string;
  name: string;
  blurb: string;
  sections: MenuSection[];
  /** Unticked "Show in the menu" in the admin (categories.in_menu, migration 27).
      Kept out of `categories`; still in `allCategories`. */
  hidden?: boolean;
  /** Made in /admin → Categories: its product types come from the database,
      and it can be deleted once empty. */
  custom?: boolean;
};

export type Subcategory = {
  slug: string;
  name: string;
  category: string;
  section: string;
  /** Future Expansion rows — only shown once the category carries stock. */
  future?: boolean;
  note?: string;
};

export type Brand = {
  slug: string;
  name: string;
  /** "direct" = client-approved direct menu link, "filter" = filter/collection link. */
  treatment: "direct" | "filter";
  /** Categories the brand is relevant to, per the Brand Placement sheet. */
  categories: string[];
  /** Optional subcategory the brand is tied to (e.g. 100% → Cycling Glasses). */
  subcategory?: string;
  /** MR.RIDER's own label — kept out of the client brand directory listing. */
  house?: boolean;
  /** Unticked "Show on the Brands page" in the admin (brands.in_directory). */
  hidden?: boolean;
  note?: string;
};

/* ---------------------------------------------------------------
   CATEGORIES — main navigation, in client-approved order
   --------------------------------------------------------------- */

/* The bike brand list the client approved. Road Bikes and Framesets are
   two aisles selling the same names, so both carry it; the menu hides any
   brand an aisle holds no stock from (see getNavAvailability). */
const BIKE_BRANDS = [
  "cannondale",
  "cervelo",
  "s-works",
  "specialized",
  "pinarello",
  "cube",
  "trek",
  "canyon",
  "xlab",
  "bmc",
  "scott",
  "merida",
];

export const categories: Category[] = [
  {
    slug: "road-bikes",
    name: "Road Bikes",
    blurb: "Complete race builds, ready to ride",
    sections: [
      {
        title: "Shop by Product",
        kind: "product",
        items: ["road-bikes"],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: BIKE_BRANDS,
        note: "Client-approved brand placement, shared with Framesets.",
      },
    ],
  },
  {
    slug: "framesets",
    name: "Framesets",
    blurb: "Bare frames and forks, built your way",
    sections: [
      {
        title: "Shop by Product",
        kind: "product",
        items: ["framesets"],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: BIKE_BRANDS,
        note: "Client-approved brand placement, shared with Road Bikes.",
      },
    ],
  },
  /* The four bike aisles below arrived with the Specialized import
     (migration 23). Unlike Road Bikes they navigate by product type: one
     brand with 70-odd models has nothing to choose between at brand level,
     and XC / trail / downhill is the real decision. */
  {
    slug: "mountain-bikes",
    name: "Mountain Bikes",
    blurb: "Cross country, trail, downhill and dirt jump",
    sections: [
      {
        title: "Shop by Type",
        kind: "product",
        items: [
          "xc-mountain-bikes",
          "trail-mountain-bikes",
          "downhill-mountain-bikes",
          "dirt-jump-bikes",
        ],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: ["specialized", "s-works"],
      },
    ],
  },
  {
    slug: "e-bikes",
    name: "E-Bikes",
    blurb: "Pedal-assist for trail, road, town and cargo",
    sections: [
      {
        title: "Shop by Type",
        kind: "product",
        items: [
          "electric-mountain-bikes",
          "electric-road-gravel-bikes",
          "electric-hybrid-bikes",
          "electric-cargo-bikes",
          "e-bike-accessories",
        ],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: ["specialized", "s-works"],
      },
    ],
  },
  {
    slug: "city-active-bikes",
    name: "City & Active Bikes",
    blurb: "Fitness, commuting and comfort riding",
    sections: [
      {
        title: "Shop by Type",
        kind: "product",
        items: ["fitness-bikes", "cruiser-comfort-bikes"],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: ["specialized"],
      },
    ],
  },
  {
    slug: "kids-bikes",
    name: "Kids Bikes",
    blurb: "Balance bikes and first mountain bikes",
    sections: [
      {
        title: "Shop by Type",
        kind: "product",
        items: ["kids-bikes"],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: ["specialized"],
      },
    ],
  },
  {
    slug: "components",
    name: "Components",
    blurb: "Drivetrain, brakes, cockpit and pedals",
    sections: [
      {
        title: "Drivetrain",
        kind: "product",
        items: [
          "groupsets",
          "cranksets",
          "chainrings-spiders",
          "cassettes",
          "chains",
          "shifters",
          "derailleurs",
        ],
      },
      {
        title: "Brakes",
        kind: "product",
        items: ["brake-pads", "disc-brake-rotors", "brake-cables-hoses"],
      },
      {
        title: "Cockpit & Contact Points",
        kind: "product",
        items: [
          "handlebars",
          "stems",
          "headsets",
          "bar-tape",
          "saddles",
          "seatposts",
          "seat-collars",
        ],
      },
      {
        title: "Pedals",
        kind: "product",
        items: ["pedals", "cleats"],
      },
      {
        title: "Cables, Spares & Small Parts",
        kind: "product",
        items: ["cables", "derailleur-hangers", "replacement-parts", "other-components"],
        note: "Use Other Components only as a fallback; avoid a vague 'Misc and others' label.",
      },
    ],
  },
  {
    slug: "wheels-tyres-tubes",
    name: "Wheels, Tyres & Tubes",
    blurb: "The whole wheel system in one aisle",
    sections: [
      {
        title: "Shop by Product",
        kind: "product",
        items: [
          "road-wheels",
          "gravel-wheels",
          "mtb-wheels",
          "clincher-tyres",
          "tubeless-tyres",
          "tubular-tyres",
          "gravel-tyres",
          "mtb-tyres",
          "inner-tubes",
          "tubeless-sealant",
          "tubeless-valves",
          "tubeless-rim-tape",
          "wheel-accessories",
        ],
      },
    ],
  },
  {
    slug: "electronics",
    name: "Electronics",
    blurb: "Computers, sensors, power meters, lights and radar",
    sections: [
      {
        title: "Shop by Product",
        kind: "product",
        items: [
          "bike-computers",
          "heart-rate-monitors",
          "speed-cadence-sensors",
          "power-meters",
          "front-lights",
          "rear-lights",
          "radar-lights",
          "electronic-accessories",
        ],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: ["garmin"],
        note: "Garmin is a brand link/filter inside Electronics, not the category name.",
      },
    ],
  },
  {
    slug: "apparel",
    name: "Apparel",
    blurb: "Rider clothing — jerseys, bibs, gloves, socks",
    sections: [
      {
        title: "Shop by Product",
        kind: "product",
        items: [
          "jerseys",
          "bib-shorts",
          "waist-shorts",
          "gilets-vests",
          "gloves",
          "socks",
          "caps-hats",
          "bib-tights",
          "skinsuits-trisuits",
          "mtb-apparel",
        ],
      },
      {
        title: "Future Expansion",
        kind: "future",
        items: ["base-layers", "jackets", "arm-leg-warmers", "casual-wear"],
        note: "Add only when enough products are available.",
      },
    ],
  },
  {
    slug: "helmets",
    name: "Helmets",
    blurb: "Shop by helmet type and brand",
    sections: [
      {
        title: "Shop by Type",
        kind: "product",
        items: [
          "road-helmets",
          "aero-helmets",
          "tt-triathlon-helmets",
          "mtb-helmets",
          "commute-casual-helmets",
          "kids-helmets",
          "helmet-accessories",
        ],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: ["fizik", "giro", "met", "specialized", "sweet-protection"],
        note: "S-Works stays a Specialized collection/filter here.",
      },
    ],
  },
  {
    slug: "shoes",
    name: "Shoes",
    blurb: "Shop by shoe type and brand",
    sections: [
      {
        title: "Shop by Type",
        kind: "product",
        items: [
          "road-cycling-shoes",
          "triathlon-shoes",
          "shoe-accessories",
          "mtb-cycling-shoes",
          "gravel-shoes",
          "footbeds-insoles",
        ],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: ["bont", "dmt", "fizik", "shimano", "specialized"],
        note: "S-Works stays a Specialized collection/filter here.",
      },
    ],
  },
  {
    slug: "accessories",
    name: "Accessories",
    blurb: "Non-electronic add-ons and rider accessories",
    sections: [
      {
        title: "Shop by Product",
        kind: "product",
        items: [
          "cycling-glasses",
          "bags-storage",
          "bottle-cages",
          "hydration-systems",
          "chamois-cream-rider-care",
          "computer-mounts",
          "racks-storage",
          "bike-accessories",
        ],
      },
      {
        title: "Eyewear Brands",
        kind: "brand",
        items: ["100-percent", "oakley", "scicon"],
      },
      {
        title: "Other Brands",
        kind: "brand",
        items: ["xlab"],
        note: "XLAB also sits under accessories/hydration, not only the bike aisles.",
      },
    ],
  },
  {
    slug: "nutrition",
    name: "Nutrition",
    blurb: "Fuel, hydration and recovery",
    sections: [
      {
        title: "Shop by Product",
        kind: "product",
        items: [
          "energy-gels",
          "energy-bars",
          "energy-chews",
          "electrolytes-hydration",
          "protein-recovery",
          "supplements",
          "energy-shots",
        ],
      },
    ],
  },
  {
    slug: "bike-care-maintenance",
    name: "Bike Care & Maintenance",
    blurb: "Cleaning, lubrication, tools and repair",
    sections: [
      {
        title: "Shop by Product",
        kind: "product",
        items: [
          "chain-lubricants",
          "cleaners-degreasers",
          "cleaning-kits",
          "brushes",
          "grease-assembly-compounds",
          "workshop-tools",
          "puncture-repair-kits",
          "tyre-levers",
          "pumps-inflation",
        ],
      },
      {
        title: "Shop by Brand",
        kind: "brand",
        items: ["dynamic-bike-care"],
        note: "Dynamic Bike Care is a brand, not a product category.",
      },
    ],
  },
];

/* ---------------------------------------------------------------
   PRODUCT TYPES — the 83 product-type rows of the Hierarchy sheet
   --------------------------------------------------------------- */

const SUBCATEGORY_NAMES: Record<string, string> = {
  // Road Bikes · Framesets — two aisles, one product type each
  "road-bikes": "Complete Road Bikes",
  framesets: "Framesets",
  // Mountain Bikes · E-Bikes · City & Active Bikes · Kids Bikes (migration 23)
  "xc-mountain-bikes": "Cross Country Bikes",
  "trail-mountain-bikes": "Trail Bikes",
  "downhill-mountain-bikes": "Downhill Bikes",
  "dirt-jump-bikes": "Dirt Jump & Pump Track Bikes",
  "electric-mountain-bikes": "Electric Mountain Bikes",
  "electric-road-gravel-bikes": "Electric Road & Gravel Bikes",
  "electric-hybrid-bikes": "Electric Hybrid & Commuter Bikes",
  "electric-cargo-bikes": "Electric Cargo Bikes",
  "e-bike-accessories": "E-Bike Parts & Accessories",
  "fitness-bikes": "Fitness Bikes",
  "cruiser-comfort-bikes": "Cruiser & Comfort Bikes",
  "kids-bikes": "Kids Bikes",
  // Components · Drivetrain
  groupsets: "Groupsets",
  cranksets: "Cranksets",
  "chainrings-spiders": "Chainrings & Spiders",
  cassettes: "Cassettes",
  chains: "Chains",
  shifters: "Shifters",
  derailleurs: "Derailleurs",
  // Components · Brakes
  "brake-pads": "Brake Pads",
  "disc-brake-rotors": "Disc Brake Rotors",
  "brake-cables-hoses": "Brake Cables & Hoses",
  // Components · Cockpit & Contact Points
  handlebars: "Handlebars",
  stems: "Stems",
  headsets: "Headsets",
  "bar-tape": "Bar Tape",
  saddles: "Saddles",
  seatposts: "Seatposts",
  "seat-collars": "Seat Collars",
  // Components · Pedals
  pedals: "Pedals",
  cleats: "Cleats",
  // Components · Cables, Spares & Small Parts
  cables: "Cables",
  "derailleur-hangers": "Derailleur Hangers",
  "replacement-parts": "Replacement Parts",
  "other-components": "Other Components",
  // Wheels, Tyres & Tubes
  "road-wheels": "Road Wheels",
  "gravel-wheels": "Gravel Wheels",
  "mtb-wheels": "MTB Wheels",
  "clincher-tyres": "Clincher Tyres",
  "tubeless-tyres": "Tubeless Tyres",
  "tubular-tyres": "Tubular Tyres",
  "gravel-tyres": "Gravel Tyres",
  "mtb-tyres": "MTB Tyres",
  "inner-tubes": "Inner Tubes",
  "tubeless-sealant": "Tubeless Sealant",
  "tubeless-valves": "Tubeless Valves",
  "tubeless-rim-tape": "Tubeless Rim Tape",
  "wheel-accessories": "Wheel Accessories",
  // Electronics
  "bike-computers": "Bike Computers",
  "heart-rate-monitors": "Heart Rate Monitors",
  "speed-cadence-sensors": "Speed & Cadence Sensors",
  "power-meters": "Power Meters",
  "front-lights": "Front Lights",
  "rear-lights": "Rear Lights",
  "radar-lights": "Radar Lights",
  "electronic-accessories": "Electronic Accessories",
  // Apparel
  jerseys: "Jerseys",
  "bib-shorts": "Bib Shorts",
  "waist-shorts": "Waist Shorts",
  "gilets-vests": "Gilets & Vests",
  gloves: "Gloves",
  socks: "Socks",
  "caps-hats": "Caps & Hats",
  "bib-tights": "Bib Tights",
  "skinsuits-trisuits": "Skinsuits & Trisuits",
  "mtb-apparel": "MTB Apparel",
  "base-layers": "Base Layers",
  jackets: "Jackets",
  "arm-leg-warmers": "Arm & Leg Warmers",
  "casual-wear": "Casual Wear",
  // Helmets
  "road-helmets": "Road Helmets",
  "aero-helmets": "Aero Helmets",
  "tt-triathlon-helmets": "Time Trial & Triathlon Helmets",
  "mtb-helmets": "MTB Helmets",
  "commute-casual-helmets": "Commute & Casual Helmets",
  "kids-helmets": "Kids Helmets",
  "helmet-accessories": "Helmet Accessories",
  // Shoes
  "road-cycling-shoes": "Road Cycling Shoes",
  "triathlon-shoes": "Triathlon Shoes",
  "shoe-accessories": "Shoe Accessories",
  "mtb-cycling-shoes": "Mountain Bike Shoes",
  "gravel-shoes": "Gravel Shoes",
  "footbeds-insoles": "Footbeds & Insoles",
  // Accessories
  "cycling-glasses": "Cycling Glasses",
  "bags-storage": "Bags & Storage",
  "bottle-cages": "Bottle Cages",
  "hydration-systems": "Hydration Systems",
  "chamois-cream-rider-care": "Chamois Cream & Rider Care",
  "computer-mounts": "Computer Mounts",
  "racks-storage": "Racks & Storage",
  "bike-accessories": "Bike Accessories",
  // Nutrition
  "energy-gels": "Energy Gels",
  "energy-bars": "Energy Bars",
  "energy-chews": "Energy Chews",
  "electrolytes-hydration": "Electrolytes & Hydration",
  "protein-recovery": "Protein & Recovery",
  supplements: "Supplements",
  "energy-shots": "Energy Shots",
  // Bike Care & Maintenance
  "chain-lubricants": "Chain Lubricants",
  "cleaners-degreasers": "Cleaners & Degreasers",
  "cleaning-kits": "Cleaning Kits",
  brushes: "Brushes",
  "grease-assembly-compounds": "Grease & Assembly Compounds",
  "workshop-tools": "Workshop Tools",
  "puncture-repair-kits": "Puncture Repair Kits",
  "tyre-levers": "Tyre Levers",
  "pumps-inflation": "Pumps & Inflation",
};

/** Product types of the given categories, in menu order. `names` holds the
    names of types made in the admin, which the table above does not know. */
function flattenTypes(list: Category[], names?: Map<string, string>): Subcategory[] {
  return list.flatMap((c) =>
    c.sections
      .filter((s) => s.kind !== "brand")
      .flatMap((s) =>
        s.items.map((slug) => ({
          slug,
          name: names?.get(slug) ?? SUBCATEGORY_NAMES[slug] ?? slug,
          category: c.slug,
          section: s.title,
          future: s.kind === "future" || undefined,
          note: s.note,
        })),
      ),
  );
}

/** Flattened product types, in menu order — hidden categories' included, so
    their products keep a name and the admin can still file things there. */
export const subcategories: Subcategory[] = flattenTypes(categories);

/* ---------------------------------------------------------------
   BRANDS — Brand Placement sheet
   --------------------------------------------------------------- */

export const brands: Brand[] = [
  {
    slug: "100-percent",
    name: "100%",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "cycling-glasses",
    note: "Keep the official numeric brand styling.",
  },
  { slug: "bmc", name: "BMC", treatment: "filter", categories: ["road-bikes", "framesets"] },
  { slug: "bont", name: "Bont", treatment: "filter", categories: ["shoes"] },
  {
    slug: "cannondale",
    name: "Cannondale",
    treatment: "filter",
    categories: ["road-bikes", "framesets"],
  },
  { slug: "canyon", name: "Canyon", treatment: "filter", categories: ["road-bikes", "framesets"] },
  {
    slug: "cervelo",
    name: "Cervélo",
    treatment: "filter",
    categories: ["road-bikes", "framesets"],
    note: "Use the accented spelling where supported.",
  },
  { slug: "cube", name: "Cube", treatment: "filter", categories: ["road-bikes", "framesets"] },
  { slug: "dmt", name: "DMT", treatment: "filter", categories: ["shoes"] },
  {
    slug: "dynamic-bike-care",
    name: "Dynamic Bike Care",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    note: "Do not use 'Dynamic care' as a subcategory.",
  },
  { slug: "fizik", name: "Fizik", treatment: "filter", categories: ["helmets", "shoes"] },
  {
    slug: "garmin",
    name: "Garmin",
    treatment: "filter",
    categories: ["electronics"],
    note: "Do not label the category 'Computer Garmin'.",
  },
  { slug: "giro", name: "Giro", treatment: "filter", categories: ["helmets"] },
  { slug: "merida", name: "Merida", treatment: "filter", categories: ["road-bikes", "framesets"] },
  {
    slug: "met",
    name: "MET",
    treatment: "filter",
    categories: ["helmets"],
    note: "Use uppercase brand styling.",
  },
  {
    slug: "oakley",
    name: "Oakley",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "cycling-glasses",
  },
  {
    slug: "pinarello",
    name: "Pinarello",
    treatment: "filter",
    categories: ["road-bikes", "framesets"],
  },
  {
    slug: "scicon",
    name: "Scicon",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "cycling-glasses",
  },
  { slug: "scott", name: "Scott", treatment: "filter", categories: ["road-bikes", "framesets"] },
  {
    slug: "shimano",
    name: "Shimano",
    treatment: "filter",
    categories: ["shoes", "components"],
    note: "Can appear across relevant product filters.",
  },
  {
    slug: "specialized",
    name: "Specialized",
    treatment: "direct",
    categories: [
      "road-bikes",
      "framesets",
      "mountain-bikes",
      "e-bikes",
      "city-active-bikes",
      "kids-bikes",
      "helmets",
      "shoes",
    ],
    note: "Client-approved placement under every bike aisle; also relevant to helmets and shoes.",
  },
  {
    slug: "s-works",
    name: "S-Works",
    treatment: "direct",
    categories: ["road-bikes", "framesets", "mountain-bikes", "e-bikes"],
    note: "Client-approved standalone link alongside Specialized. Elsewhere it stays a Specialized collection.",
  },
  {
    slug: "sweet-protection",
    name: "Sweet Protection",
    treatment: "filter",
    categories: ["helmets"],
  },
  { slug: "trek", name: "Trek", treatment: "filter", categories: ["road-bikes", "framesets"] },
  {
    slug: "xlab",
    name: "XLAB",
    treatment: "direct",
    categories: ["road-bikes", "framesets", "accessories"],
    note: "Client-approved under both bike aisles; also listed under accessories/hydration.",
  },
  {
    slug: "mr-rider",
    name: "MR.RIDER",
    treatment: "filter",
    categories: ["apparel", "nutrition"],
    house: true,
    note: "The club's own label.",
  },

  /* ---- Supplier catalogue brands (migration 17) ----------------
     The 25 above are the client-approved directory. These are the
     rest of the range that arrived with the catalogue import —
     every one of them has stock. `categories` is derived from what
     each brand actually sells, so the mega-menu only offers a brand
     under an aisle it has products in, and getNavAvailability still
     hides any that fall out of stock. */
  { slug: "3t", name: "3T", treatment: "filter", categories: ["components"] },
  {
    slug: "applied-nutrition",
    name: "Applied Nutrition",
    treatment: "filter",
    categories: ["nutrition"],
  },
  {
    slug: "ass-magic",
    name: "Ass Magic",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "chamois-cream-rider-care",
  },
  { slug: "blackburn", name: "Blackburn", treatment: "filter", categories: ["electronics"] },
  { slug: "bonk-breaker", name: "Bonk Breaker", treatment: "filter", categories: ["nutrition"] },
  {
    slug: "camelbak",
    name: "CamelBak",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "hydration-systems",
  },
  {
    slug: "castelli",
    name: "Castelli",
    treatment: "filter",
    categories: ["accessories", "apparel", "shoes"],
  },
  {
    slug: "ceramicspeed",
    name: "CeramicSpeed",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "chain-lubricants",
  },
  {
    slug: "chamois-buttr",
    name: "Chamois Butt'r",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "chamois-cream-rider-care",
  },
  {
    slug: "chris-king",
    name: "Chris King",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "grease-assembly-compounds",
  },
  {
    slug: "clif",
    name: "Clif",
    treatment: "filter",
    categories: ["nutrition"],
    subcategory: "energy-bars",
  },
  {
    slug: "continental",
    name: "Continental",
    treatment: "filter",
    categories: ["wheels-tyres-tubes"],
  },
  {
    slug: "crankbrothers",
    name: "Crankbrothers",
    treatment: "filter",
    categories: ["apparel", "bike-care-maintenance", "components", "shoes"],
  },
  {
    slug: "deity",
    name: "Deity",
    treatment: "filter",
    categories: ["components"],
    subcategory: "pedals",
  },
  {
    slug: "dk",
    name: "DK",
    treatment: "filter",
    categories: ["wheels-tyres-tubes"],
    subcategory: "road-wheels",
  },
  { slug: "elite", name: "Elite", treatment: "filter", categories: ["accessories"] },
  {
    slug: "ems",
    name: "EMS",
    treatment: "filter",
    categories: ["nutrition"],
    subcategory: "energy-bars",
  },
  {
    slug: "enduro",
    name: "Enduro",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "grease-assembly-compounds",
  },
  { slug: "enve", name: "ENVE", treatment: "filter", categories: ["accessories", "components"] },
  { slug: "ergon", name: "Ergon", treatment: "filter", categories: ["apparel", "components"] },
  {
    slug: "ezi-grip",
    name: "Ezi Grip",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "racks-storage",
  },
  {
    slug: "favero",
    name: "Favero",
    treatment: "filter",
    categories: ["components", "electronics"],
  },
  {
    slug: "feedback-sports",
    name: "Feedback Sports",
    treatment: "filter",
    categories: ["accessories", "bike-care-maintenance"],
  },
  {
    slug: "flextail",
    name: "Flextail",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "pumps-inflation",
  },
  {
    slug: "fsa",
    name: "FSA",
    treatment: "filter",
    categories: ["components"],
    subcategory: "handlebars",
  },
  { slug: "galfer", name: "Galfer", treatment: "filter", categories: ["components"] },
  {
    slug: "generic",
    name: "Generic Brand",
    treatment: "filter",
    categories: ["accessories", "apparel", "components"],
  },
  {
    slug: "hammerhead",
    name: "Hammerhead",
    treatment: "filter",
    categories: ["electronics"],
    subcategory: "bike-computers",
  },
  {
    slug: "ism",
    name: "ISM",
    treatment: "filter",
    categories: ["components"],
    subcategory: "saddles",
  },
  {
    slug: "juice-lubes",
    name: "Juice Lubes",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
  },
  {
    slug: "k-edge",
    name: "K-Edge",
    treatment: "filter",
    categories: ["electronics"],
    subcategory: "bike-computers",
  },
  { slug: "knog", name: "Knog", treatment: "filter", categories: ["electronics"] },
  { slug: "lazer", name: "Lazer", treatment: "filter", categories: ["helmets"] },
  {
    slug: "lezyne",
    name: "Lezyne",
    treatment: "filter",
    categories: ["accessories", "bike-care-maintenance"],
  },
  {
    slug: "look",
    name: "LOOK",
    treatment: "filter",
    /* BUG-03 — both of LOOK's road-bikes products are the 895 Vitesse and
       T20 Sprint TRACK FRAMES, moved to Framesets by migration 22. /brands
       lists a brand under an aisle only if it is declared here AND has stock
       there, so without 'framesets' LOOK would vanish from the bike aisles
       entirely. 'road-bikes' stays for the same reason every other bike brand
       carries both: the in-stock check decides what actually renders. */
    categories: ["components", "electronics", "road-bikes", "framesets"],
  },
  {
    slug: "magene",
    name: "Magene",
    treatment: "filter",
    categories: ["components", "electronics"],
  },
  {
    slug: "magicshine",
    name: "Magicshine",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "pumps-inflation",
  },
  {
    slug: "milkit",
    name: "MilKit",
    treatment: "filter",
    categories: ["wheels-tyres-tubes"],
    subcategory: "tubeless-valves",
  },
  {
    slug: "moonlight",
    name: "Moonlight",
    treatment: "filter",
    categories: ["electronics"],
    subcategory: "front-lights",
  },
  {
    slug: "morgan-blue",
    name: "Morgan Blue",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "workshop-tools",
  },
  {
    slug: "muc-off",
    name: "Muc-Off",
    treatment: "filter",
    categories: ["accessories", "bike-care-maintenance"],
  },
  {
    slug: "pass-quest",
    name: "PassQuest",
    treatment: "filter",
    categories: ["components"],
    subcategory: "chainrings-spiders",
  },
  { slug: "pirelli", name: "Pirelli", treatment: "filter", categories: ["wheels-tyres-tubes"] },
  { slug: "pro", name: "PRO", treatment: "filter", categories: ["components"] },
  { slug: "ravemen", name: "Ravemen", treatment: "filter", categories: ["electronics"] },
  { slug: "redshift", name: "Redshift", treatment: "filter", categories: ["components"] },
  {
    slug: "reserve",
    name: "Reserve",
    treatment: "filter",
    categories: ["wheels-tyres-tubes"],
    subcategory: "road-wheels",
  },
  {
    slug: "rock-n-roll",
    name: "Rock N Roll",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "chain-lubricants",
  },
  { slug: "rotor", name: "Rotor", treatment: "filter", categories: ["components"] },
  {
    slug: "roval",
    name: "Roval",
    treatment: "filter",
    categories: ["components", "wheels-tyres-tubes"],
  },
  {
    slug: "ryder",
    name: "Ryder",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "pumps-inflation",
  },
  { slug: "schwalbe", name: "Schwalbe", treatment: "filter", categories: ["wheels-tyres-tubes"] },
  {
    slug: "sdg",
    name: "SDG",
    treatment: "filter",
    categories: ["components"],
    subcategory: "other-components",
  },
  {
    slug: "seasucker",
    name: "SeaSucker",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "racks-storage",
  },
  {
    slug: "selle-italia",
    name: "Selle Italia",
    treatment: "filter",
    categories: ["components"],
    subcategory: "saddles",
  },
  {
    slug: "shotgun",
    name: "Shotgun",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "racks-storage",
  },
  { slug: "sis", name: "SIS", treatment: "filter", categories: ["accessories", "nutrition"] },
  { slug: "sportful", name: "Sportful", treatment: "filter", categories: ["apparel"] },
  {
    slug: "squirt",
    name: "Squirt",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
    subcategory: "chain-lubricants",
  },
  { slug: "sram", name: "SRAM", treatment: "filter", categories: ["components"] },
  {
    slug: "stages",
    name: "Stages",
    treatment: "filter",
    categories: ["electronics"],
    subcategory: "power-meters",
  },
  {
    slug: "stans",
    name: "Stan's NoTubes",
    treatment: "filter",
    categories: ["bike-care-maintenance", "wheels-tyres-tubes"],
  },
  { slug: "styrkr", name: "Styrkr", treatment: "filter", categories: ["nutrition"] },
  {
    slug: "supacaz",
    name: "Supacaz",
    treatment: "filter",
    categories: ["accessories", "components"],
  },
  {
    slug: "sweet-cheeks",
    name: "Sweet Cheeks",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "chamois-cream-rider-care",
  },
  {
    slug: "swissstop",
    name: "SwissStop",
    treatment: "filter",
    categories: ["components"],
    subcategory: "brake-pads",
  },
  { slug: "team-issue", name: "Team Issue", treatment: "filter", categories: ["apparel", "shoes"] },
  {
    slug: "thomson",
    name: "Thomson",
    treatment: "filter",
    categories: ["components"],
    subcategory: "stems",
  },
  {
    slug: "thule",
    name: "Thule",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "racks-storage",
  },
  {
    slug: "topeak",
    name: "Topeak",
    treatment: "filter",
    categories: ["accessories", "bike-care-maintenance"],
  },
  {
    slug: "tru-tension",
    name: "Tru-Tension",
    treatment: "filter",
    categories: ["bike-care-maintenance"],
  },
  { slug: "ulac", name: "ULAC", treatment: "filter", categories: ["accessories"] },
  { slug: "velobike", name: "Velobike", treatment: "filter", categories: ["components"] },
  { slug: "velotoze", name: "VeloToze", treatment: "filter", categories: ["apparel", "shoes"] },
  {
    slug: "vision",
    name: "Vision",
    treatment: "filter",
    categories: ["components"],
    subcategory: "handlebars",
  },
  { slug: "vittoria", name: "Vittoria", treatment: "filter", categories: ["wheels-tyres-tubes"] },
  { slug: "wahoo", name: "Wahoo", treatment: "filter", categories: ["components", "electronics"] },
  {
    slug: "xxf",
    name: "XXF",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "bike-accessories",
  },
  {
    slug: "yakima",
    name: "Yakima",
    treatment: "filter",
    categories: ["accessories"],
    subcategory: "racks-storage",
  },
];

/* ---------------------------------------------------------------
   UTILITY NAVIGATION — order 11 and 12
   --------------------------------------------------------------- */

export const utilityNav = [
  {
    href: "/brands",
    label: "Brands",
    note: "Dedicated brand directory; do not mix brands with product types.",
  },
  { href: "/sale", label: "Sale", note: "Promotional and clearance products." },
];

/* ---------------------------------------------------------------
   LOOKUPS
   --------------------------------------------------------------- */

/** Every category, hidden ones included — the admin's pick-lists, names and
    breadcrumbs read this. `categories` is what the menu, footer, homepage and
    shop rail show. Both are kept up to date by applyTaxonomy(). */
export const allCategories: Category[] = [...categories];

const categoryBySlug = new Map(allCategories.map((c) => [c.slug, c]));
const subcategoryBySlug = new Map(subcategories.map((s) => [s.slug, s]));
const brandBySlug = new Map(brands.map((b) => [b.slug, b]));

export function getCategory(slug: string | undefined): Category | undefined {
  return slug ? categoryBySlug.get(slug) : undefined;
}

export function getSubcategory(slug: string | undefined): Subcategory | undefined {
  return slug ? subcategoryBySlug.get(slug) : undefined;
}

export function getBrand(slug: string | undefined): Brand | undefined {
  return slug ? brandBySlug.get(slug) : undefined;
}

export function categoryName(slug: string): string {
  return categoryBySlug.get(slug)?.name ?? slug;
}

export function subcategoryName(slug: string | undefined): string {
  if (!slug) return "";
  return subcategoryBySlug.get(slug)?.name ?? slug;
}

export function brandName(slug: string): string {
  return brandBySlug.get(slug)?.name ?? slug;
}

/** Product types belonging to a category, future-expansion rows excluded by default. */
export function subcategoriesOf(
  categorySlug: string,
  { includeFuture = false } = {},
): Subcategory[] {
  return subcategories.filter(
    (s) => s.category === categorySlug && (includeFuture || !s.future),
  );
}

/** The client brand directory — the club's own label is listed separately. */
export const directoryBrands = brands.filter((b) => !b.house);

/* ---------------------------------------------------------------
   BRANDS AND CATEGORIES FROM THE DATABASE (migrations 26 and 27)

   The lists above are the client-approved starting point. The live lists
   are public.brands and public.categories, which the club edits from
   /admin → Brands and /admin → Categories: a new brand or category, a
   corrected name, the aisles a brand belongs in, a category taken off the
   menu. applyTaxonomy() lays those rows over this module, in place, so
   every brandName(), categoryName(), subcategoriesOf(), menu section and
   pick-list in the app — server and browser alike — reads the club's
   current lists without each caller having to fetch them.

   Called on the server by loadTaxonomy() (lib/db.ts) and in the browser by
   <TaxonomySync> in the root layout, with the same rows, so the two render
   the same thing. Idempotent: the same rows twice is a no-op. A list that
   could not be read (null) leaves that part of the module as it is.
   --------------------------------------------------------------- */

/** One row of public.brands, as the site reads it. */
export type BrandRow = {
  slug: string;
  name: string;
  /** Absent until migration 26 runs — the code's aisles are kept then. */
  categories?: string[] | null;
  in_directory?: boolean | null;
  house?: boolean | null;
};

/** One row of public.categories, as the site reads it (migration 27). */
export type CategoryRow = {
  slug: string;
  name: string;
  blurb?: string | null;
  sort_order?: number | null;
  in_menu?: boolean | null;
  /** Product types of a category made in the admin. Null for the original
      fifteen, whose product types and menu columns are the code's. */
  types?: { slug: string; name: string }[] | null;
};

export type TaxonomyRows = {
  brands: BrandRow[] | null;
  categories: CategoryRow[] | null;
};

const cloneCategory = (c: Category): Category => ({
  ...c,
  sections: c.sections.map((s) => ({ ...s, items: [...s.items] })),
});
const BASE_CATEGORIES = new Map(categories.map((c) => [c.slug, cloneCategory(c)]));
const BASE_CATEGORY_ORDER = new Map(categories.map((c, i) => [c.slug, i]));
const BASE_BRANDS: Brand[] = brands.map((b) => ({ ...b, categories: [...b.categories] }));
const BASE_BRAND_SECTIONS = new Map(
  categories.map((c) => [
    c.slug,
    c.sections.filter((s) => s.kind === "brand").map((s) => [...s.items]),
  ]),
);
let appliedTaxonomy = "";

export function applyTaxonomy(rows: TaxonomyRows | null | undefined): void {
  if (!rows) return;
  const key = JSON.stringify(rows);
  if (key === appliedTaxonomy) return;
  appliedTaxonomy = key;
  applyCategories(rows.categories);
  applyBrands(rows.brands);
}

function applyCategories(rows: CategoryRow[] | null): void {
  // No rows = the database was unreachable, or migration 27 has not run.
  if (!rows || rows.length === 0) return;

  const typeNames = new Map<string, string>();
  const rank = (r: CategoryRow) => r.sort_order ?? Number.MAX_SAFE_INTEGER;
  const next: Category[] = rows
    .filter((r) => r.slug && r.name)
    .map((r, i) => ({ r, i }))
    .sort(
      (a, b) =>
        rank(a.r) - rank(b.r) ||
        (BASE_CATEGORY_ORDER.get(a.r.slug) ?? Infinity) -
          (BASE_CATEGORY_ORDER.get(b.r.slug) ?? Infinity) ||
        a.i - b.i,
    )
    .map(({ r }) => {
      const base = BASE_CATEGORIES.get(r.slug);
      const types = Array.isArray(r.types)
        ? r.types.filter((t) => t && t.slug && t.name)
        : null;
      for (const t of types ?? []) typeNames.set(t.slug, t.name);

      /* The original categories keep the code's menu columns. One made in the
         admin gets a column of its own product types, and a Shop by Brand
         column that applyBrands() fills from the brands ticked for it. */
      const sections: MenuSection[] =
        base && !types
          ? cloneCategory(base).sections
          : [
              {
                title: "Shop by Type",
                kind: "product",
                items: (types ?? []).map((t) => t.slug),
              },
              { title: "Shop by Brand", kind: "brand", items: [] },
            ];

      return {
        slug: r.slug,
        name: r.name,
        blurb: r.blurb ?? base?.blurb ?? "",
        sections,
        hidden: r.in_menu === false || undefined,
        custom: types ? true : undefined,
      };
    });
  if (next.length === 0) return;

  allCategories.splice(0, allCategories.length, ...next);
  categories.splice(0, categories.length, ...next.filter((c) => !c.hidden));
  categoryBySlug.clear();
  for (const c of allCategories) categoryBySlug.set(c.slug, c);

  subcategories.splice(0, subcategories.length, ...flattenTypes(allCategories, typeNames));
  subcategoryBySlug.clear();
  for (const s of subcategories) subcategoryBySlug.set(s.slug, s);
}

function applyBrands(rows: BrandRow[] | null): void {
  const base = new Map(BASE_BRANDS.map((b) => [b.slug, b]));

  // No rows = the database was unreachable or empty; the brand list stands.
  if (rows && rows.length > 0) {
    const next: Brand[] = rows
      .filter((r) => r.slug && r.name)
      .map((r) => {
        const known = base.get(r.slug);
        return {
          ...(known ?? { treatment: "filter" as const }),
          slug: r.slug,
          name: r.name,
          categories: Array.isArray(r.categories) ? r.categories : (known?.categories ?? []),
          house: r.house ?? known?.house ?? undefined,
          hidden: r.in_directory === false || undefined,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

    brands.splice(0, brands.length, ...next);
    brandBySlug.clear();
    for (const b of brands) brandBySlug.set(b.slug, b);
    directoryBrands.splice(
      0,
      directoryBrands.length,
      ...brands.filter((b) => !b.house && !b.hidden),
    );
  }

  /* Menu columns — redone every time, because applyCategories() may have
     just rebuilt the categories. The approved placements stay where the
     sheet put them, as long as the brand still exists and still lists that
     aisle.

     The sheet gave many brands an aisle without a menu link (Look under Road
     Bikes, most accessory brands), so "belongs in the aisle" cannot by itself
     mean "linked from its menu". Only what the club ADDS in the admin does:
     a new brand's aisles, an aisle newly ticked on an existing brand, or any
     brand ticked for a category made in the admin. That joins the aisle's
     "Shop by Brand" column (its last brand column where it has none by that
     name, e.g. Accessories → Other Brands). Aisles with no brand column at
     all (Components, Apparel…) offer brands through the shop filters only,
     as before. */
  const added = (b: Brand, cat: string) => {
    const known = base.get(b.slug);
    return !known || !known.categories.includes(cat);
  };
  for (const c of allCategories) {
    const sections = c.sections.filter((s) => s.kind === "brand");
    if (sections.length === 0) continue;
    const approved = BASE_BRAND_SECTIONS.get(c.slug) ?? [];
    const belongs = (slug: string) => brandBySlug.get(slug)?.categories.includes(c.slug) ?? false;
    sections.forEach((s, si) => {
      s.items = (approved[si] ?? []).filter(belongs);
    });
    const target =
      sections.find((s) => /^shop by brand/i.test(s.title)) ?? sections[sections.length - 1];
    const placed = new Set(sections.flatMap((s) => s.items));
    for (const b of brands) {
      if (b.house || placed.has(b.slug) || !b.categories.includes(c.slug)) continue;
      if (added(b, c.slug)) target.items.push(b.slug);
    }
  }
}

/** Lower-case, hyphenated id for a new brand or category: "Factor" →
    "factor", "100%" → "100-percent", "Muc-Off" → "muc-off",
    "Gravel & Adventure" → "gravel-and-adventure". */
export function brandSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/%/g, " percent ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const categorySlug = brandSlug;

/* Aisles that navigate CATEGORY → BRAND → MODEL rather than
   category → product type.

   Every other aisle has real product types to break down — Components alone
   has Drivetrain, Brakes, Cockpit, Pedals and Spares. A road bike is just a
   road bike, so "Shop by Product" there held a single entry and the menu had
   nothing in it. What a rider is actually choosing between is a Cervélo and a
   Canyon, and then which model, so that is what the menu offers: the brand is
   the heading and its models are the items underneath — the same shape as
   Components, filled with the things that actually vary. */
export const MODEL_NAV_CATEGORIES = ["road-bikes", "framesets"] as const;

export function isModelNavCategory(slug: string): boolean {
  return (MODEL_NAV_CATEGORIES as readonly string[]).includes(slug);
}

/** Models listed under one brand before the menu defers to "see all". */
export const MODELS_PER_BRAND = 6;

/** Brands the sheet places inside a category, in menu order. */
export function brandsOf(categorySlug: string): Brand[] {
  const category = categoryBySlug.get(categorySlug);
  if (!category) return [];
  const ordered = category.sections
    .filter((s) => s.kind === "brand")
    .flatMap((s) => s.items);
  return ordered
    .map((slug) => brandBySlug.get(slug))
    .filter((b): b is Brand => Boolean(b));
}

/* ---------------------------------------------------------------
   BREADCRUMBS — Home > Components > Drivetrain > Chains
   --------------------------------------------------------------- */

export type Crumb = { label: string; href?: string };

export function breadcrumbs(
  categorySlug?: string,
  subcategorySlug?: string,
  brandSlug?: string,
): Crumb[] {
  const trail: Crumb[] = [{ label: "Home", href: "/" }, { label: "Shop", href: "/shop" }];
  const category = getCategory(categorySlug);
  if (category) {
    trail.push({ label: category.name, href: `/shop?cat=${category.slug}` });
  }
  const sub = getSubcategory(subcategorySlug);
  if (sub && (!category || sub.category === category.slug)) {
    const parent = getCategory(sub.category);
    if (!category && parent) {
      trail.splice(2, 0, { label: parent.name, href: `/shop?cat=${parent.slug}` });
    }
    // The section itself is a menu grouping, not a filterable page.
    if (sub.section !== "Shop by Product" && sub.section !== "Shop by Type") {
      trail.push({ label: sub.section });
    }
    // An aisle with a single product type of the same name (Framesets ›
    // Framesets) reads as a stutter — the category crumb already said it.
    const parentName = (parent ?? category)?.name;
    if (sub.name !== parentName) trail.push({ label: sub.name });
  }
  const brand = getBrand(brandSlug);
  if (brand) trail.push({ label: brand.name });
  return trail;
}

/* ---------------------------------------------------------------
   LEGACY SLUGS — keep pre-restructure links and bookmarks working
   --------------------------------------------------------------- */

export const legacyCategorySlugs: Record<string, { cat: string; sub?: string }> = {
  accessories: { cat: "accessories" },
  apparel: { cat: "apparel" },
  helmets: { cat: "helmets" },
  shoes: { cat: "shoes" },
  nutrition: { cat: "nutrition" },
  components: { cat: "components" },
  drivetrain: { cat: "components" },
  parts: { cat: "components" },
  tyres: { cat: "wheels-tyres-tubes" },
  // The combined aisle, split into two. "road-bikes" needs no entry any
  // more — it is a live category slug and resolves on its own.
  "road-bikes-framesets": { cat: "road-bikes" },
  "frame-sets": { cat: "framesets", sub: "framesets" },
  "bike-maintenance": { cat: "bike-care-maintenance" },
};

/** Resolve a ?cat= value, accepting both current and pre-restructure slugs.

    A product type that still resolves outranks a category slug that no
    longer does: an old link like ?cat=road-bikes-framesets&sub=framesets
    has to land on Framesets, not on Road Bikes filtered to a product type
    it does not carry — which would silently show nothing. */
export function resolveCategoryParam(
  cat?: string,
  sub?: string,
): { cat?: string; sub?: string } {
  const subSlug = getSubcategory(sub)?.slug;
  if (cat && categoryBySlug.has(cat)) return { cat, sub: subSlug };

  // Stale or missing cat — let the product type name its own aisle.
  const owner = getSubcategory(subSlug)?.category;
  if (owner) return { cat: owner, sub: subSlug };

  const legacy = cat ? legacyCategorySlugs[cat] : undefined;
  if (legacy) return { cat: legacy.cat, sub: legacy.sub };
  return { cat: undefined, sub: subSlug };
}

/* ---------------------------------------------------------------
   SEARCH SYNONYMS — Developer Notes: map common terms and
   misspellings so tyre/tire, HR strap, bar and tube all land.
   --------------------------------------------------------------- */

export const synonymGroups: string[][] = [
  ["tyre", "tyres", "tire", "tires"],
  ["tube", "tubes", "inner tube", "inner tubes"],
  ["bar", "bars", "handlebar", "handlebars"],
  ["heart rate", "heart-rate", "hr strap", "heart rate strap", "hrm"],
  ["computer", "gps", "head unit", "bike computer"],
  ["power meter", "powermeter", "power"],
  ["bib", "bibs", "bib short", "bib shorts"],
  ["gilet", "gilets", "vest", "vests"],
  ["cap", "caps", "hat", "hats"],
  ["crankset", "cranksets", "crank", "chainset"],
  ["groupset", "groupsets", "group set"],
  ["seatpost", "seatposts", "seat post"],
  ["headset", "headsets", "head set"],
  ["brake pad", "brake pads", "break pads", "pads"],
  ["puncture", "puncher", "repair kit", "repair kits"],
];

/** Expand a search term into itself plus any mapped synonyms. */
export function expandQuery(query: string): string[] {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  const matches = new Set<string>([term]);
  for (const group of synonymGroups) {
    if (group.some((word) => word === term || word.includes(term) || term.includes(word))) {
      for (const word of group) matches.add(word);
    }
  }
  return [...matches];
}
