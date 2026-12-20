"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { ADD, CHECK, COMPARE_ARROWS } from "@/components/ui/icons";
import { button, ICON_BUTTON } from "@/components/ui/styles";
import type { AuctionItem } from "@/lib/auction/auction";
import { compareHref, isComparable, MAX_COMPARED } from "@/lib/gear/compare";
import { toggleCompared, useCompareList } from "@/lib/gear/use-compare-list";

function useCompared(item: AuctionItem) {
  const list = useCompareList();
  const isAdded = list.some(({ id }) => id === item.id);
  const isSameKind = list.every((other) => isComparable(other, item));
  const isFull = !isAdded && isSameKind && list.length >= MAX_COMPARED;
  return {
    list,
    isAdded,
    isFull,
    hint: isFull
      ? `Сравнить можно не больше ${MAX_COMPARED} предметов`
      : isSameKind
        ? undefined
        : "Сейчас в сравнении предметы другого вида: оно начнётся заново",
  };
}

/** Gathers items for a comparison, and opens it once there is something to compare. */
export function CompareButton({ item }: { item: AuctionItem }) {
  const { list, isAdded, isFull, hint } = useCompared(item);
  return (
    <>
      <button
        type="button"
        onClick={() => toggleCompared(item)}
        disabled={isFull}
        aria-pressed={isAdded}
        title={hint}
        className={button(isAdded ? "tonal" : "outlined", "small")}
      >
        <Icon path={isAdded ? CHECK : ADD} size={18} />
        {isAdded ? "В сравнении" : "Добавить в сравнение"}
      </button>
      {list.length > 1 && (
        <Link
          href={compareHref(list.map(({ id }) => id))}
          prefetch={false}
          className={button("filled", "small")}
        >
          <Icon path={COMPARE_ARROWS} size={18} />
          Сравнить {list.length}
        </Link>
      )}
    </>
  );
}

/** The same on an item's card in a list. */
export function CompareToggle({ item }: { item: AuctionItem }) {
  const { isAdded, isFull, hint } = useCompared(item);
  const label = isAdded ? "Убрать из сравнения" : "Добавить в сравнение";
  return (
    <button
      type="button"
      onClick={() => toggleCompared(item)}
      disabled={isFull}
      aria-pressed={isAdded}
      aria-label={`${label}: ${item.name}`}
      title={hint ?? label}
      className={`${ICON_BUTTON} mr-2 size-10 self-center aria-pressed:bg-secondary-container aria-pressed:text-on-secondary-container`}
    >
      <Icon path={isAdded ? CHECK : ADD} size={20} />
    </button>
  );
}
