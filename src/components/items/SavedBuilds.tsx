"use client";

import { useState } from "react";
import {
  isSameBuild,
  MAX_NAME_LENGTH,
  MAX_SAVED,
  type Saved,
} from "@/lib/gear/saved-builds";
import { CHIP } from "./combat-parts";

/** The name itself, or with a number if something else has it. */
function freeName(name: string, taken: string[]) {
  const base = name.slice(0, MAX_NAME_LENGTH - 3);
  if (!taken.includes(base)) return base;
  let number = 2;
  while (taken.includes(`${base} ${number}`)) number++;
  return `${base} ${number}`;
}

/** Opens what was saved before, and saves what is there now. */
export function SavedBuilds<T>({
  label,
  saved,
  current,
  suggestedName,
  onOpen,
  onNew,
  onSave,
}: {
  label: string;
  saved: Saved<T>[];
  /** Null if there is nothing to save. */
  current: T | null;
  suggestedName: string;
  onOpen: (build: T) => void;
  onNew: () => void;
  onSave: (saved: Saved<T>[]) => void;
}) {
  const [openName, setOpenName] = useState<string | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const same = saved.find(({ build }) => isSameBuild(build, current));
  if (current === null && (openName !== null || typed !== null)) {
    setOpenName(null);
    setTyped(null);
  } else if (same && same.name !== openName) {
    // Opened elsewhere, such as from the comparison.
    const isOpenSame = saved.some(
      ({ name, build }) => name === openName && isSameBuild(build, current),
    );
    if (!isOpenSame) setOpenName(same.name);
  }

  const names = saved.map(({ name }) => name);
  // It may have been removed elsewhere.
  const open = openName !== null && names.includes(openName) ? openName : null;
  const name = typed ?? open ?? freeName(suggestedName, names);
  const trimmed = name.trim();
  const known = saved.find((one) => one.name === trimmed);
  const isSaved = known !== undefined && isSameBuild(known.build, current);
  const isFull = !known && saved.length >= MAX_SAVED;

  function save() {
    if (current === null || !trimmed || isSaved || isFull) return;
    const next = { name: trimmed, build: current };
    onSave(
      known
        ? saved.map((one) => (one === known ? next : one))
        : [...saved, next],
    );
    setOpenName(trimmed);
    setTyped(null);
  }

  return (
    <div className="flex flex-col gap-1.5">
      {saved.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12.5px] text-muted">{label}:</span>
          {saved.map((one) => (
            <button
              key={one.name}
              type="button"
              aria-pressed={current !== null && one.name === open}
              onClick={() => {
                onOpen(one.build);
                setOpenName(one.name);
                setTyped(null);
              }}
              className={`${CHIP} aria-pressed:border-ink aria-pressed:text-ink`}
            >
              <span className="truncate">{one.name}</span>
            </button>
          ))}
          {current !== null && (
            <button type="button" onClick={onNew} className={CHIP}>
              + Новый
            </button>
          )}
        </div>
      )}
      {current !== null && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          className="flex flex-wrap items-center gap-1.5"
        >
          <input
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => setTyped(event.target.value)}
            aria-label={`${label}: название`}
            className="h-8 min-w-0 flex-1 basis-40 rounded-md border border-solid border-edge-217 bg-surface px-2 text-[13px] text-ink outline-none focus:border-ink"
          />
          <button
            type="submit"
            disabled={!trimmed || isSaved || isFull}
            className={`${CHIP} disabled:cursor-default disabled:opacity-50`}
          >
            {isSaved ? "Сохранено" : known ? "Обновить" : "Сохранить"}
          </button>
          {open !== null && (
            <button
              type="button"
              onClick={() => {
                onSave(saved.filter((one) => one.name !== open));
                setOpenName(null);
              }}
              className={CHIP}
            >
              Удалить
            </button>
          )}
          {isFull && (
            <span role="status" className="text-[12.5px] text-muted">
              Сохранить можно до {MAX_SAVED}, удалите лишнее
            </span>
          )}
        </form>
      )}
    </div>
  );
}
