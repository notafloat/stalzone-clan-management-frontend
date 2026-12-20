"use client";

import { useState, type ReactNode } from "react";
import { GearIcon } from "@/components/gear/GearIcon";
import { SearchField } from "@/components/ui/SearchField";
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
      <div className="flex">
        <SearchField
          label={label}
          value={query}
          onChange={setQuery}
          onKeyDown={(event) => {
            if (event.key === "Enter" && results[0]) pick(results[0]);
            if (event.key === "Escape") setQuery("");
          }}
        />
      </div>
      {isSearching ? (
        <ul
          aria-label="Найденные предметы"
          className="max-h-75 overflow-auto rounded-md bg-surface-container py-2"
        >
          {results.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => pick(item)}
                className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent state-layer px-4 py-2 text-left text-body-medium text-on-surface -outline-offset-3"
              >
                <GearIcon item={item} size={28} />
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="max-w-[45%] flex-none truncate text-body-small text-on-surface-variant">
                  {classLabel(item.category)}
                </span>
              </button>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-4 py-2 text-body-medium text-on-surface-variant">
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
