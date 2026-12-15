/* What the listing screens show while they load, in the shape of what is
   coming so the page fills in rather than jumps. */

const bar = "block animate-pulse bg-line/50";

export function FormSkeleton() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-12 px-6 py-12 md:py-16">
      <p role="status" className="sr-only">
        Loading the form…
      </p>
      <div aria-hidden>
        <span className={`${bar} mb-6 h-3 w-32`} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <span className={`${bar} aspect-square`} />
        </div>
      </div>
      <div aria-hidden className="flex flex-col gap-5">
        <span className={`${bar} h-3 w-32`} />
        <span className={`${bar} h-12`} />
        <div className="grid gap-5 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={`${bar} h-12`} />
          ))}
        </div>
        <span className={`${bar} h-40`} />
      </div>
    </div>
  );
}

export function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="sr-only">
        Loading your listings…
      </p>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden className="flex gap-5 border border-line bg-chalk p-5">
          <span className={`${bar} size-28 shrink-0`} />
          <span className="flex flex-1 flex-col gap-3">
            <span className={`${bar} h-3 w-24`} />
            <span className={`${bar} h-6 w-2/3`} />
            <span className={`${bar} h-3 w-1/3`} />
          </span>
        </div>
      ))}
    </div>
  );
}
