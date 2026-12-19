"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { GearIcon } from "@/components/gear/GearIcon";
import { auctionCategoryLabel, type AuctionItem } from "@/lib/auction/auction";
import { foldText } from "@/lib/fold";

const MAX_RESULTS = 50;

let catalog: Promise<AuctionItem[]> | undefined;

function loadCatalog() {
  catalog ??= fetch("/api/auction/items")
    .then(async (response) => {
      if (!response.ok) throw new Error(`Items: ${response.status}`);
      return ((await response.json()) as { items: AuctionItem[] }).items;
    })
    .catch((error) => {
      catalog = undefined;
      throw error;
    });
  return catalog;
}

type Entry = { item: AuctionItem; name: string; text: string };

/** Every word in the name first, then those that only match with the class. */
function search(index: Entry[], query: string) {
  const words = query
    .split(/\s+/)
    .map((word) => foldText(word))
    .filter(Boolean);
  if (words.length === 0) return [];
  const byName: AuctionItem[] = [];
  const byClass: AuctionItem[] = [];
  for (const { item, name, text } of index) {
    if (words.every((word) => name.includes(word))) byName.push(item);
    else if (words.every((word) => text.includes(word))) byClass.push(item);
  }
  const startsFirst = (a: AuctionItem, b: AuctionItem) =>
    Number(!foldText(a.name).startsWith(words[0])) -
    Number(!foldText(b.name).startsWith(words[0]));
  return [...byName.sort(startsFirst), ...byClass];
}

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

  const index = useMemo(
    () =>
      (items ?? []).map((item) => {
        const name = foldText(item.name);
        return {
          item,
          name,
          text: `${name} ${foldText(auctionCategoryLabel(item.category))}`,
        };
      }),
    [items],
  );
  const results = useMemo(
    () => search(index, query).slice(0, MAX_RESULTS),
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
    <div className="flex min-w-0 flex-col gap-1.5">
      <input
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={handleKey}
        placeholder="Название предмета или класс: «Пустышка», «патроны 7.62»…"
        role="combobox"
        aria-label="Найти предмет"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={
          isOpen && results[active] ? `${listId}-${active}` : undefined
        }
        autoFocus
        className="h-11 w-full rounded-md border border-solid border-edge-217 bg-surface px-3.5 text-[15px] text-ink outline-none placeholder:text-dim-179 focus:border-ink"
      />
      {isOpen && (
        <div
          id={listId}
          role="listbox"
          aria-label="Найденные предметы"
          className="max-h-[min(60vh,440px)] overflow-auto rounded-md border border-solid border-line bg-surface"
        >
          {results.map((item, i) => (
            <div
              key={item.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => open(item)}
              className={`flex cursor-pointer items-center gap-3 px-3 py-1.5 text-[14px] ${i === active ? "bg-hover" : ""}`}
            >
              <GearIcon item={item} size={32} />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <span className="max-w-[45%] flex-none truncate text-[12.5px] text-muted">
                {auctionCategoryLabel(item.category)}
              </span>
            </div>
          ))}
          {results.length === 0 && (
            <div className="px-3 py-2.5 text-[13.5px] text-muted">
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
