"use client";

import { useState } from "react";
import { Panel } from "@/components/clan/Panel";
import { ItemCharacteristics } from "@/components/gear/ItemCharacteristics";
import { itemStatsPath, MAX_GEAR_LEVEL } from "@/lib/gear/gear";

const LEVELS = Array.from({ length: MAX_GEAR_LEVEL + 1 }, (_, level) => level);

/** The item's card from the game's database, at any upgrade level it can have. */
export function AuctionCharacteristics({
  item,
  canUpgrade,
}: {
  item: { category: string; id: string };
  /** Armour, weapons and artefacts. */
  canUpgrade: boolean;
}) {
  const [level, setLevel] = useState(0);
  return (
    <Panel
      title="Характеристики"
      aside={
        canUpgrade && (
          <label className="flex items-center gap-2 text-[12.5px] text-muted">
            Заточка
            <select
              value={level}
              onChange={(event) => setLevel(Number(event.target.value))}
              className="h-7 rounded-[5px] border border-solid border-edge-217 bg-surface px-1.5 font-jetbrains-mono text-[12.5px] text-ink"
            >
              {LEVELS.map((value) => (
                <option key={value} value={value}>
                  +{value}
                </option>
              ))}
            </select>
          </label>
        )
      }
      className=""
    >
      <div className="flex flex-col gap-3 px-4 py-3.5">
        <ItemCharacteristics path={itemStatsPath(item, level)} mainTitle="" />
      </div>
    </Panel>
  );
}
