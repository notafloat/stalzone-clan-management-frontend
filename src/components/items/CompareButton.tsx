"use client";

import Link from "next/link";
import type { AuctionItem } from "@/lib/auction/auction";
import { compareHref, isComparable, MAX_COMPARED } from "@/lib/gear/compare";
import { toggleCompared, useCompareList } from "@/lib/gear/use-compare-list";
import { HEADER_LINK } from "./ItemHeader";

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
        className={`${HEADER_LINK} cursor-pointer disabled:cursor-default disabled:opacity-50`}
      >
        {isAdded ? "✓ В сравнении" : "Добавить в сравнение"}
      </button>
      {list.length > 1 && (
        <Link
          href={compareHref(list.map(({ id }) => id))}
          prefetch={false}
          className={HEADER_LINK}
        >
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
      className={`flex w-10 flex-none cursor-pointer items-center justify-center border-0 border-l border-solid border-line bg-transparent text-[16px] hover:bg-hover disabled:cursor-default disabled:opacity-40 ${isAdded ? "font-bold text-ink" : "text-muted"}`}
    >
      {isAdded ? "✓" : "+"}
    </button>
  );
}
