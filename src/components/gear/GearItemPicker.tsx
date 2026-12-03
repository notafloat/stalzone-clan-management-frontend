"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import {
  categoryLabel,
  rankColor,
  type CatalogItem,
  type GearItem,
} from "@/lib/gear/gear";
import { indexCatalog, searchItems } from "@/lib/gear/search";
import { useCatalog } from "./use-catalog";

const MAX_RESULTS = 40;

/** Finds an item of the game by its name, the name of a skin, or its class. */
export function GearItemPicker({
  artefacts = false,
  label,
  placeholder,
  disabled,
  onPick,
}: {
  /** Finds artefacts instead of everything else. */
  artefacts?: boolean;
  label: string;
  placeholder: string;
  disabled?: boolean;
  onPick: (item: GearItem) => void;
}) {
  const { items, hasFailed } = useCatalog();
  const index = useMemo(
    () =>
      indexCatalog(
        (items ?? []).filter(({ kind }) => (kind === "artefact") === artefacts),
      ),
    [items, artefacts],
  );
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(
    () => searchItems(index, query).slice(0, MAX_RESULTS),
    [index, query],
  );
  const isOpen = query.trim() !== "";

  function search(value: string) {
    setQuery(value);
    setActive(0);
  }

  function pick(item: CatalogItem) {
    search("");
    onPick(item);
  }

  function handleKey(event: KeyboardEvent) {
    if (!isOpen) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = Math.min(results.length - 1, Math.max(0, active + step));
      setActive(next);
      document
        .getElementById(`${listId}-${next}`)
        ?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (results[active]) pick(results[active].item);
    } else if (event.key === "Escape") {
      // Only clears the search. The dialog around it stays open.
      event.stopPropagation();
      search("");
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <input
        value={query}
        onChange={(event) => search(event.target.value)}
        onKeyDown={handleKey}
        placeholder={placeholder}
        disabled={disabled}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={
          isOpen && results[active] ? `${listId}-${active}` : undefined
        }
        className="h-9 w-full rounded-md border border-solid border-edge-217 bg-surface px-2.5 text-sm text-ink outline-none placeholder:text-dim-179 focus:border-ink"
      />
      {isOpen && (
        <div
          id={listId}
          role="listbox"
          aria-label={label}
          className="max-h-56 overflow-auto rounded-md border border-solid border-line bg-surface"
        >
          {results.map(({ item, skin }, i) => (
            <div
              key={item.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              data-gear-option={item.id}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(item)}
              className={`flex cursor-pointer items-center gap-2 px-2.5 py-1.75 text-[13.5px] ${i === active ? "bg-hover" : ""}`}
            >
              <span
                className="size-1.75 flex-none rounded-full"
                style={{ backgroundColor: rankColor(item.rank) }}
              />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <span className="max-w-[45%] flex-none truncate text-[12px] text-muted">
                {skin ? `скин ${skin}` : categoryLabel(item)}
              </span>
            </div>
          ))}
          {results.length === 0 && (
            <div className="px-2.5 py-2 text-[13px] text-muted">
              {hasFailed
                ? "Не удалось загрузить список предметов"
                : items
                  ? "Такого предмета нет"
                  : "Загружаю список предметов…"}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
