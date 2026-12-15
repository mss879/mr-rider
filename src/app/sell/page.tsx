import type { Metadata } from "next";
import { Suspense } from "react";
import PageHero from "@/components/PageHero";
import SellForm from "@/components/listings/SellForm";
import { FormSkeleton } from "@/components/listings/Skeletons";

export const metadata: Metadata = {
  title: "Sell an Item",
  description:
    "Sell your bike, parts or kit to riders across Sri Lanka. The club checks every item for condition and authenticity before it goes live.",
  alternates: { canonical: "/sell" },
};

export default function SellPage() {
  return (
    <>
      <PageHero
        eyebrow="Member listings"
        title="Sell an item."
        blurb="We invite our community members to list items for sale, subject to full verification of condition and details. Only genuine products are approved."
      />
      {/* The form reads ?edit= in the browser, so the page itself stays static. */}
      <Suspense fallback={<FormSkeleton />}>
        <SellForm />
      </Suspense>
    </>
  );
}
