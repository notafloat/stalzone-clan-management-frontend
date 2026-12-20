"use client";

import { useState } from "react";
import { SortArrow } from "@/components/ui/SortArrow";
import {
  formatPrice,
  levelOf,
  QUALITIES,
  qualityLabel,
  type AuctionLot,
} from "@/lib/auction/auction";

type SortKey = "level" | "unit" | "buyout" | "bid" | "amount" | "ends";

const LEVEL_COLUMN = { key: "level", label: "Заточка" } as const;
const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "unit", label: "Выкуп за шт." },
  { key: "buyout", label: "Выкуп" },
  { key: "bid", label: "Ставка" },
  { key: "amount", label: "Штук" },
  { key: "ends", label: "Осталось" },
];

const HEADER_CELL =
  "h-12 px-4 text-left text-label-medium whitespace-nowrap text-on-surface-variant";
const CELL = "h-10 px-4 font-mono text-body-medium whitespace-nowrap";

/** Lots without the value, such as those that can't be bought out, go last whichever way. */
function sortValue(lot: AuctionLot, key: SortKey, now: number) {
  switch (key) {
    case "level":
      return levelOf(lot);
    case "unit":
      return lot.buyoutPrice === null ? null : lot.buyoutPrice / lot.amount;
    case "buyout":
      return lot.buyoutPrice;
    case "bid":
      return lot.bid;
    case "amount":
      return lot.amount;
    case "ends":
      return Date.parse(lot.endTime) - now;
  }
}

function timeLeft(endTime: string, now: number) {
  const minutes = Math.round((Date.parse(endTime) - now) / 60_000);
  if (minutes <= 0) return "закончился";
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours} ч ${minutes % 60} мин`
    : `${Math.floor(hours / 24)} д ${hours % 24} ч`;
}

export function AuctionLots({
  lots,
  isArtefact,
  now,
}: {
  lots: AuctionLot[];
  isArtefact: boolean;
  /** When the page was made, so that the server and the browser agree. */
  now: number;
}) {
  const [sort, setSort] = useState<{ key: SortKey; isAscending: boolean }>({
    key: "unit",
    isAscending: true,
  });
  const sorted = [...lots].sort((a, b) => {
    const [x, y] = [sortValue(a, sort.key, now), sortValue(b, sort.key, now)];
    if (x === null || y === null)
      return Number(x === null) - Number(y === null);
    return sort.isAscending ? x - y : y - x;
  });

  function sortBy(key: SortKey) {
    setSort((current) => ({
      key,
      isAscending: current.key === key ? !current.isAscending : true,
    }));
  }

  return (
    <div className="max-h-120 overflow-auto">
      <table className="w-full border-collapse">
        <thead className="sticky top-0 bg-surface-container">
          <tr>
            {isArtefact && <th className={HEADER_CELL}>Редкость</th>}
            {(isArtefact ? [LEVEL_COLUMN, ...COLUMNS] : COLUMNS).map(
              ({ key, label }) => (
                <th
                  key={key}
                  aria-sort={
                    sort.key === key
                      ? sort.isAscending
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                  className={HEADER_CELL}
                >
                  <button
                    type="button"
                    onClick={() => sortBy(key)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 border-0 bg-transparent p-0"
                  >
                    {label}
                    {sort.key === key && (
                      <SortArrow isAscending={sort.isAscending} />
                    )}
                  </button>
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map((lot, i) => (
            <tr
              key={i}
              className="border-b border-solid border-outline-variant/50 last:border-b-0"
            >
              {isArtefact && (
                <td className="h-10 px-4 text-body-medium whitespace-nowrap">
                  {lot.quality !== null && (
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2 flex-none rounded-full"
                        style={{
                          backgroundColor: QUALITIES[lot.quality]?.color,
                        }}
                      />
                      {qualityLabel(lot.quality)}
                    </span>
                  )}
                </td>
              )}
              {isArtefact && (
                <td
                  className={`${CELL} ${lot.level ? "text-on-surface" : "text-outline"}`}
                >
                  +{levelOf(lot)}
                </td>
              )}
              <td className={`${CELL} font-medium text-on-surface`}>
                {lot.buyoutPrice === null
                  ? "—"
                  : formatPrice(lot.buyoutPrice / lot.amount)}
              </td>
              <td className={`${CELL} text-on-surface-variant`}>
                {lot.buyoutPrice === null
                  ? "нет"
                  : formatPrice(lot.buyoutPrice)}
              </td>
              <td className={`${CELL} text-on-surface-variant`}>
                {lot.bid === null ? "нет" : formatPrice(lot.bid)}
              </td>
              <td className={`${CELL} text-on-surface-variant`}>
                {lot.amount}
              </td>
              <td className={`${CELL} text-on-surface-variant`}>
                {timeLeft(lot.endTime, now)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
