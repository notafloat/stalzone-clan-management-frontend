"use client";

import { useState } from "react";
import { LocalTime } from "@/components/LocalTime";
import {
  categoryLabel,
  formatLevel,
  GEAR_KINDS,
  isConfirmed,
  MAX_GEAR_LEVEL,
  shortGearName,
  SOURCE_LABELS,
  type PlayerGear,
} from "@/lib/gear/gear";
import { Artefacts } from "./Artefacts";
import { GearDetails } from "./GearDetails";
import { GearIcon } from "./GearIcon";

/** A player's gear by kind. Each item opens what is known about it. */
export function GearList({
  player,
  gear,
  canEdit,
}: {
  player: { uuid: string; name: string };
  gear: PlayerGear[];
  canEdit: boolean;
}) {
  const [opened, setOpened] = useState<PlayerGear | null>(null);
  const groups = GEAR_KINDS.map(({ id, label }) => ({
    id,
    label,
    items: gear.filter(({ kind }) => kind === id),
  })).filter(({ items }) => items.length > 0);

  return (
    <>
      {groups.map(({ id, label, items }) => (
        <div key={id} data-gear-group={id}>
          <h3 className="mb-1 text-title-small text-on-surface-variant">
            {label}
          </h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-x-3 gap-y-1">
            {items.map((item) => (
              <div key={item.id} data-gear-item={item.id}>
                <GearTile item={item} onOpen={() => setOpened(item)} />
                <div className="pr-2 pb-1.5 pl-14.5">
                  <Artefacts artefacts={item.artefacts} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
      {opened && (
        <GearDetails
          player={player}
          item={opened}
          canEdit={canEdit}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  );
}

function GearTile({ item, onOpen }: { item: PlayerGear; onOpen: () => void }) {
  return (
    <button
      type="button"
      title={[
        item.name,
        categoryLabel(item),
        SOURCE_LABELS[item.source],
        item.confirmedBy && `добавил ${item.confirmedBy}`,
      ]
        .filter(Boolean)
        .join(" · ")}
      onClick={onOpen}
      className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-sm border-0 bg-transparent state-layer p-2 text-left text-on-surface"
    >
      <GearIcon item={item} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.75">
          <span className="min-w-0 truncate text-label-large">
            {shortGearName(item)}
          </span>
          <span
            className={`ml-auto flex-none font-mono text-body-medium ${item.level === MAX_GEAR_LEVEL ? "font-medium text-on-surface" : "text-on-surface-variant"}`}
          >
            {formatLevel(item.kind, item.level)}
          </span>
        </span>
        <span
          className={`mt-0.5 block truncate text-body-small ${isConfirmed(item) ? "text-on-surface-variant" : "text-warning"}`}
        >
          {isConfirmed(item) ? "подтверждено" : "не подтверждено"}{" "}
          <LocalTime value={item.confirmedAt} format="date" />
        </span>
      </span>
    </button>
  );
}
