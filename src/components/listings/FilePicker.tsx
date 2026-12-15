"use client";

import { useRef } from "react";
import { mono } from "./styles";

/* A row of uploaded files: photos of the item, or proof it is genuine.
   Uploading happens as each file is picked, so a failure shows up beside
   the file and not at the end of a long form. */

export type Slot = {
  key: string;
  name: string;
  /** Where to show it from: a local preview or a short-lived link. */
  preview: string;
  pdf: boolean;
  /** Bucket path, once it is up. */
  path: string | null;
};

export default function FilePicker({
  slots,
  max,
  accept,
  addLabel,
  firstIsMain = false,
  onAdd,
  onRemove,
  onMain,
}: {
  slots: Slot[];
  max: number;
  accept: string;
  addLabel: string;
  firstIsMain?: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
  onMain?: (key: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {slots.map((s, i) => (
          <li key={s.key} className="flex flex-col border border-line bg-chalk">
            <div className="relative aspect-square overflow-clip bg-white">
              {s.pdf ? (
                <span className={`${mono} absolute inset-0 grid place-items-center p-3 text-center`}>
                  PDF
                  <span className="block max-w-full truncate normal-case tracking-normal">{s.name}</span>
                </span>
              ) : s.preview ? (
                // A local preview or a signed link to a private file: neither
                // can go through the image optimiser.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.preview} alt={`${addLabel} ${i + 1}`} className="absolute inset-0 size-full object-cover" />
              ) : null}
              {!s.path && (
                <span
                  role="status"
                  className={`${mono} absolute inset-0 grid animate-pulse place-items-center bg-chalk/80`}
                >
                  Uploading…
                </span>
              )}
              {firstIsMain && i === 0 && (
                <span className={`${mono} absolute left-0 top-2 bg-ink px-2 py-1 font-semibold text-chalk`}>
                  Main photo
                </span>
              )}
            </div>
            <div className="flex border-t border-line">
              {firstIsMain && i > 0 && onMain && (
                <button
                  type="button"
                  disabled={!s.path}
                  onClick={() => onMain(s.key)}
                  className={`${mono} flex-1 whitespace-nowrap border-r border-line px-1 py-2.5 !tracking-[0.06em] hover:bg-ink hover:text-chalk disabled:opacity-50`}
                >
                  Make main
                </button>
              )}
              <button
                type="button"
                disabled={!s.path}
                onClick={() => onRemove(s.key)}
                aria-label={`Remove ${s.name}`}
                className={`${mono} flex-1 px-1 py-2.5 !tracking-[0.06em] text-ink-soft hover:bg-ink hover:text-chalk disabled:opacity-50`}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
        {slots.length < max && (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className={`${mono} hatch-light flex h-full min-h-32 w-full flex-col items-center justify-center gap-1 border border-dashed border-ink/40 p-3 font-semibold transition-colors duration-200 ease-out hover:border-ink`}
            >
              <span aria-hidden className="text-2xl leading-none">
                +
              </span>
              {addLabel}
              <span className="font-normal text-ink-soft">
                {slots.length} of {max}
              </span>
            </button>
          </li>
        )}
      </ul>
      <input
        ref={input}
        type="file"
        multiple
        accept={accept}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          // Cleared so picking the same file again still counts as a change.
          e.target.value = "";
          if (files.length) onAdd(files);
        }}
      />
    </div>
  );
}
