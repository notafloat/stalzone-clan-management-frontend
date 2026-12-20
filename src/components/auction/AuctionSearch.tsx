"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { GearIcon } from "@/components/gear/GearIcon";
import { SearchField } from "@/components/ui/SearchField";
import { auctionCategoryLabel, type AuctionItem } from "@/lib/auction/auction";
import { indexItems, loadCatalog, searchItems } from "@/lib/auction/search";

const MAX_RESULTS = 50;

export function AuctionSearch({
  basePath = "/auction",
}: {
  /** Where an item opens: its prices or its card. */
  basePath?: "/auction" | "/items";
}) {
  const router = useRouter();
  const [items, setItems] = useState<AuctionItem[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  useEffect(() => {
    let isWanted = true;
    loadCatalog().then(
      (loaded) => isWanted && setItems(loaded),
      () => isWanted && setHasFailed(true),
    );
    return () => {
      isWanted = false;
    };
  }, []);

  const index = useMemo(() => indexItems(items ?? []), [items]);
  const results = useMemo(
    () => searchItems(index, query).slice(0, MAX_RESULTS),
    [index, query],
  );
  const isOpen = query.trim() !== "";

  function open(item: AuctionItem) {
    router.push(`${basePath}/${item.id}`);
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
      if (results[active]) open(results[active]);
    } else if (event.key === "Escape") {
      setQuery("");
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <SearchField
        label="Найти предмет"
        placeholder="Название предмета или класс"
        value={query}
        onChange={(value) => {
          setQuery(value);
          setActive(0);
        }}
        isLarge
        autoFocus
        onKeyDown={handleKey}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={
          isOpen && results[active] ? `${listId}-${active}` : undefined
        }
      />
      {isOpen && (
        <div
          id={listId}
          role="listbox"
          aria-label="Найденные предметы"
          className="max-h-[min(60vh,440px)] overflow-auto rounded-md bg-surface-container py-2"
        >
          {results.map((item, i) => (
            <div
              key={item.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => open(item)}
              className={`flex cursor-pointer items-center gap-4 px-4 py-2 text-body-large ${i === active ? "bg-on-surface/8" : ""}`}
            >
              <GearIcon item={item} size={32} />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <span className="max-w-[45%] flex-none truncate text-body-small text-on-surface-variant">
                {auctionCategoryLabel(item.category)}
              </span>
            </div>
          ))}
          {results.length === 0 && (
            <div className="px-4 py-2 text-body-medium text-on-surface-variant">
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
