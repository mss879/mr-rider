import type { Metadata } from "next";
import AccountPanel from "@/components/AccountPanel";
import PageHero from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Account",
  description:
    "Request a rider account. Once the club approves it, ask about anything on the floor — the club answers in your inquiry inbox.",
  /* A robots.txt disallow is a request not to CRAWL, and a page that is
     never crawled can still be indexed from an inbound link — with no
     description, because the crawler was not allowed to read one. This is
     the header that actually says "do not index", and it is why the two
     signals are not redundant. */
  robots: { index: false, follow: false },
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; mode?: string | string[] }>;
}) {
  // A repeated ?next= resolves to an array — take the first, never assume.
  const { next: raw, mode } = await searchParams;
  const next = Array.isArray(raw) ? raw[0] : raw;
  // Members-only pages send visitors here to ask for an account first.
  const start = (Array.isArray(mode) ? mode[0] : mode) === "signup" ? "signup" : "signin";

  return (
    <>
      <PageHero
        eyebrow="Rider account"
        title="Ask the club."
        blurb="There are no prices on the floor. Request an account, and once the club approves it, ask about any product — the club replies in a thread you can come back to."
      />
      <AccountPanel next={next} start={start} />
    </>
  );
}
