"use client";

import { useRouter } from "next/navigation";
import { GearIcon } from "@/components/gear/GearIcon";
import { Icon } from "@/components/ui/Icon";
import { ADD } from "@/components/ui/icons";
import { chip } from "@/components/ui/styles";
import type { AuctionItem } from "@/lib/auction/auction";
import { compareHref } from "@/lib/gear/compare";
import { ItemSearch } from "./ItemSearch";

const MAX_SUGGESTIONS = 8;

/** Adds one more item to a comparison: a similar one, or any of its kind by name. */
export function AddComparedItem({
  ids,
  others,
}: {
  ids: string[];
  /** The most similar first. */
  others: AuctionItem[];
}) {
  const router = useRouter();

  function add({ id }: AuctionItem) {
    router.replace(compareHref([...ids, id]), { scroll: false });
  }

  return (
    <ItemSearch
      items={others}
      label="Добавить предмет к сравнению"
      emptyText="Среди похожих такого предмета нет"
      onPick={add}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-body-small text-on-surface-variant">
          Похожие:
        </span>
        {others.slice(0, MAX_SUGGESTIONS).map((item) => (
          <button
            key={item.id}
            type="button"
            aria-label={`Добавить: ${item.name}`}
            onClick={() => add(item)}
            className={chip(false)}
          >
            <GearIcon item={item} size={20} />
            <span className="max-w-50 truncate">{item.name}</span>
            <Icon path={ADD} size={18} />
          </button>
        ))}
      </div>
    </ItemSearch>
  );
}
