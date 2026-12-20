"use client";

import { useState } from "react";
import { FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { ADD } from "@/components/ui/icons";
import { button, TEXT_FIELD } from "@/components/ui/styles";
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
    <div className="flex flex-col gap-2">
      {saved.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body-small text-on-surface-variant">
            {label}:
          </span>
          {saved.map((one) => (
            <FilterChip
              key={one.name}
              isSelected={current !== null && one.name === open}
              onClick={() => {
                onOpen(one.build);
                setOpenName(one.name);
                setTyped(null);
              }}
            >
              <span className="truncate">{one.name}</span>
            </FilterChip>
          ))}
          {current !== null && (
            <button type="button" onClick={onNew} className={CHIP}>
              <Icon path={ADD} size={18} />
              Новый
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
          className="flex flex-wrap items-center gap-2"
        >
          <input
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => setTyped(event.target.value)}
            aria-label={`${label}: название`}
            className={`${TEXT_FIELD} h-8 min-w-0 flex-1 basis-40 px-3`}
          />
          <button
            type="submit"
            disabled={!trimmed || isSaved || isFull}
            className={button("tonal", "small")}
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
              className={button("danger", "small")}
            >
              Удалить
            </button>
          )}
          {isFull && (
            <span
              role="status"
              className="text-body-small text-on-surface-variant"
            >
              Сохранить можно до {MAX_SAVED}, удалите лишнее
            </span>
          )}
        </form>
      )}
    </div>
  );
}
