"use client";

import { useState, type ReactNode } from "react";
import { GearIcon } from "@/components/gear/GearIcon";
import type { AuctionItem } from "@/lib/auction/auction";
import { classLabel } from "@/lib/auction/groups";
import { foldText } from "@/lib/fold";

const MAX_RESULTS = 30;

/** Finds one of the given items by its name or class. */
export function ItemSearch({
  items,
  label,
  emptyText,
  onPick,
  children,
}: {
  items: AuctionItem[];
  label: string;
  emptyText: string;
  onPick: (item: AuctionItem) => void;
  /** Shown while nothing is being searched for. */
  children?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const isSearching = query.trim() !== "";
  const words = query.split(/\s+/).map((word) => foldText(word));
  const results = isSearching
    ? items
        .filter(({ name, category }) => {
          const text = foldText(`${name} ${classLabel(category)}`);
          return words.every((word) => text.includes(word));
        })
        .slice(0, MAX_RESULTS)
    : [];

  function pick(item: AuctionItem) {
    setQuery("");
    onPick(item);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && results[0]) pick(results[0]);
          if (event.key === "Escape") setQuery("");
        }}
        placeholder={label}
        aria-label={label}
        className="h-10 w-full max-w-130 rounded-md border border-solid border-edge-217 bg-surface px-3.5 text-[14px] text-ink outline-none placeholder:text-dim-179 focus:border-ink"
      />
      {isSearching ? (
        <ul
          aria-label="Найденные предметы"
          className="max-h-75 max-w-130 overflow-auto rounded-md border border-solid border-line bg-surface"
        >
          {results.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => pick(item)}
                className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-3 py-1.5 text-left text-[14px] text-ink hover:bg-hover focus-visible:bg-hover"
              >
                <GearIcon item={item} size={28} />
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="max-w-[45%] flex-none truncate text-[12.5px] text-muted">
                  {classLabel(item.category)}
                </span>
              </button>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-3 py-2.5 text-[13.5px] text-muted">
              {emptyText}
            </li>
          )}
        </ul>
      ) : (
        children
      )}
    </div>
  );
}
