import Image from "next/image";
import Link from "next/link";
import ArrowCta from "@/components/ArrowCta";
import { IMAGERY } from "@/lib/imagery";

/* The last thing on the page. Two doors on purpose: applying is the ask, but
   a rider account is the smaller step for someone who wants to try the club
   by asking about one product first — and it is a real door, not a decoy. */

export default function JoinCta({ productCount }: { productCount: number }) {
  return (
    <section className="relative isolate overflow-clip border-t border-line bg-carbon text-chalk">
      {/* The closing image is the empty road, not another crowd: the section
          argues that the floor is waiting on one application, and a single
          rider under a lot of sky says that better than a peloton does. */}
      <Image
        src={IMAGERY.road.src}
        alt=""
        aria-hidden
        width={IMAGERY.road.width}
        height={IMAGERY.road.height}
        sizes="100vw"
        quality={55}
        data-parallax="7"
        className="pointer-events-none absolute inset-0 -z-10 size-full object-cover object-center"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-r from-carbon/95 from-15% via-carbon/70 via-55% to-carbon/40"
      />
      <span
        aria-hidden
        data-drift
        className="headline ghost-dark pointer-events-none absolute -right-2 top-2 select-none text-[clamp(4rem,14vw,11rem)] leading-none"
      >
        JOIN
      </span>

      <div className="relative mx-auto max-w-7xl px-6 py-20 md:py-28">
        <p
          data-reveal="fade"
          className="mb-5 font-mono text-[11px] uppercase tracking-[0.22em] text-chalk/50"
        >
          Membership
        </p>

        {/* Plain text under the split: the second line used to sit in a
            span that only restated the colour it already inherited. */}
        <h2 data-split className="headline max-w-4xl text-[clamp(2.6rem,8vw,6rem)]">
          The floor is open.{" "}
          <br />
          The door isn&apos;t.
        </h2>

        <p
          data-reveal="fade"
          className="mt-8 max-w-lg text-sm leading-relaxed text-chalk/65"
        >
          {productCount} items on the racks, a drop every morning at 09:00 and
          a live auction floor — waiting on one approved application. Two
          minutes to apply, read by a person, reviewed weekly.
        </p>

        <div
          data-reveal
          className="mt-10 flex flex-col items-start gap-5 sm:flex-row sm:items-center"
        >
          <ArrowCta href="/apply" tone="chalk">
            Apply for membership
          </ArrowCta>
          <Link
            href="/account"
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-chalk underline decoration-chalk/60 decoration-2 underline-offset-4 transition-colors duration-200 ease-out hover:text-chalk/80"
          >
            Or request a rider account first →
          </Link>
        </div>
      </div>
    </section>
  );
}
