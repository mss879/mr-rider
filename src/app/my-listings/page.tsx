import type { Metadata } from "next";
import MyListings from "@/components/listings/MyListings";
import PageHero from "@/components/PageHero";

export const metadata: Metadata = {
  title: "My Listings",
  description: "The items you are selling on MR.RIDER, and where each one stands.",
  // One rider's own items. See /account for why this sits alongside the
  // robots.txt disallow.
  robots: { index: false, follow: false },
};

export default function MyListingsPage() {
  return (
    <>
      <PageHero
        eyebrow="Your items"
        title="My listings."
        blurb="Everything you are selling, and where each item stands. Change it, mark it as sold or take it down here."
      />
      <MyListings />
    </>
  );
}
