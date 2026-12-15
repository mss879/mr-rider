"use client";

export type Tab =
  | "inquiries"
  | "enquiries"
  | "listings"
  | "products"
  | "brands"
  | "categories"
  | "auction"
  | "applications"
  | "clients"
  | "accounts"
  | "coaching"
  | "launch";

/* The menu, grouped by what the admin came to do. Product Inquiries and
   Contact Messages used to be "Inquiry Inbox" and "Enquiries", two names for
   what sounded like one thing. */
const MENU: { group: string; tabs: { id: Tab; label: string }[] }[] = [
  {
    group: "Messages",
    tabs: [
      { id: "inquiries", label: "Product Inquiries" },
      { id: "enquiries", label: "Contact Messages" },
    ],
  },
  {
    group: "Shop",
    tabs: [
      { id: "listings", label: "Member Listings" },
      { id: "products", label: "Products" },
      { id: "brands", label: "Brands" },
      { id: "categories", label: "Categories" },
      { id: "auction", label: "Auction" },
    ],
  },
  {
    group: "People",
    tabs: [
      { id: "applications", label: "Applications" },
      { id: "clients", label: "Clients" },
      { id: "accounts", label: "Accounts" },
    ],
  },
  {
    group: "Website",
    tabs: [
      { id: "coaching", label: "Coaching" },
      { id: "launch", label: "Launch" },
    ],
  },
];

/** /admin#listings opens on that tab: a refresh stays where it was, and the
    emails can link straight to the right place. */
export function tabFromUrl(): Tab {
  const wanted = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  const found = MENU.flatMap((g) => g.tabs).find((t) => t.id === wanted);
  // Otherwise the inquiries: that is where the daily work is.
  return found?.id ?? "inquiries";
}

/** "Products", or "Member Listings (2)" when two are waiting. */
const withCount = (label: string, count?: number) => (count ? `${label} (${count})` : label);

export default function AdminMenu({
  tab,
  waiting,
  onPick,
}: {
  tab: Tab;
  /** How many things are waiting for the admin, by tab. */
  waiting: Partial<Record<Tab, number>>;
  onPick: (tab: Tab) => void;
}) {
  return (
    <>
      {/* Phones and small screens: one menu instead of a wall of buttons. */}
      <div className="mb-8 lg:hidden">
        <label
          htmlFor="admin-menu"
          className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft"
        >
          Go to
        </label>
        <select
          id="admin-menu"
          value={tab}
          onChange={(e) => onPick(e.target.value as Tab)}
          className="w-full border border-ink bg-chalk px-3 py-3.5 text-base font-semibold"
        >
          {MENU.map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.tabs.map((t) => (
                <option key={t.id} value={t.id}>
                  {withCount(t.label, waiting[t.id])}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <nav aria-label="Back office" className="hidden lg:sticky lg:top-28 lg:block">
        {MENU.map((g) => (
          <div key={g.group} className="mb-6">
            <p className="mb-1.5 px-3 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft">
              {g.group}
            </p>
            <ul>
              {g.tabs.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onPick(t.id)}
                    aria-current={tab === t.id ? "page" : undefined}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors duration-200 ease-out ${
                      tab === t.id ? "bg-ink font-semibold text-chalk" : "hover:bg-line/40"
                    }`}
                  >
                    {t.label}
                    {!!waiting[t.id] && (
                      <span
                        aria-label={`${waiting[t.id]} waiting`}
                        className={`min-w-5 px-1.5 text-center font-mono text-[11px] font-semibold leading-5 ${
                          tab === t.id ? "bg-chalk text-ink" : "bg-ink text-chalk"
                        }`}
                      >
                        {waiting[t.id]}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}
