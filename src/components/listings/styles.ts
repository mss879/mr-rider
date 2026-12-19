/* The form and button styles the listing screens share, matching the rest
   of the site's forms. */

export const label =
  "mb-1.5 block font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
export const field =
  "w-full border bg-chalk px-3 py-3 text-base sm:text-sm transition-colors duration-200 ease-out placeholder:text-ink-soft/60";
export const border = (bad: boolean) => (bad ? "border-ink font-medium" : "border-line");
export const errText =
  "mt-1 block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink";
export const legend =
  "mb-4 w-full border-b border-line pb-2 font-mono text-[10px] uppercase tracking-[0.28em] text-ink-soft";
export const hint = "mt-1.5 text-xs leading-relaxed text-ink-soft";
export const alertBox =
  "border border-ink bg-chalk px-4 py-3 text-sm font-semibold leading-relaxed text-ink";
export const btnDark =
  "bg-ink px-5 py-3 text-center font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-chalk transition-colors duration-200 ease-out hover:bg-ink-soft disabled:opacity-60";
export const btnLine =
  "border border-ink px-5 py-3 text-center font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors duration-200 ease-out hover:bg-ink hover:text-chalk disabled:opacity-60";
export const btnQuiet =
  "border border-line px-5 py-3 text-center font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-soft transition-colors duration-200 ease-out hover:border-ink hover:text-ink disabled:opacity-60";
export const mono = "font-mono text-[10px] uppercase tracking-[0.16em]";
