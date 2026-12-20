import { LocalTime } from "@/components/LocalTime";
import {
  hasStatus,
  STALE_GEAR_DAYS,
  type GearState,
} from "@/lib/gear/clan-gear";
import {
  canUpgrade,
  categoryLabel,
  isConfirmed,
  MAX_GEAR_LEVEL,
  rankColor,
  shortGearName,
  type GearKind,
  type PlayerGear,
} from "@/lib/gear/gear";
import { DAY_FORMS, pluralRu } from "@/lib/plural";

const MAX_ITEMS = 3;
const UNCONFIRMED_HINT = "Не подтверждено: видели только в операции";

export const GEAR_GROUPS: {
  label: string;
  kinds: GearKind[];
  /** The width of its column in the clan's table. */
  columnClass: string;
}[] = [
  { label: "Броня", kinds: ["armor"], columnClass: "w-[19%]" },
  { label: "Оружие", kinds: ["weapon"], columnClass: "w-[22%]" },
  { label: "Ближний бой", kinds: ["melee"], columnClass: "w-[13%]" },
  {
    label: "Контейнеры и рюкзаки",
    kinds: ["container", "backpack"],
    columnClass: "w-[16%]",
  },
];

const artefactNames = ({ artefacts }: PlayerGear) =>
  artefacts.map(({ name, level }) => `${name} +${level}`);

/** A dot in the colour of the rank, the name and the level, then "?" if nobody has confirmed it. */
export function GearName({ item }: { item: PlayerGear }) {
  return (
    <>
      <span
        className="size-1.5 flex-none rounded-full"
        style={{ backgroundColor: rankColor(item.rank) }}
      />
      <span className="truncate">{shortGearName(item)}</span>
      {canUpgrade(item.kind) && (
        <span
          className={`flex-none font-mono ${item.level === MAX_GEAR_LEVEL ? "font-medium" : "text-on-surface-variant"}`}
        >
          +{item.level}
        </span>
      )}
      {!isConfirmed(item) && (
        <span
          aria-label="не подтверждено"
          className="flex-none font-medium text-warning"
        >
          ?
        </span>
      )}
    </>
  );
}

const CHIP =
  "inline-flex h-6 max-w-full items-center gap-1.5 rounded-sm bg-surface-container-highest px-2 text-body-small text-on-surface";

export function GearChips({
  items,
  onOpen,
}: {
  items: PlayerGear[];
  /** Makes each item a button. */
  onOpen?: (item: PlayerGear) => void;
}) {
  const rest = items.slice(MAX_ITEMS);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {items.slice(0, MAX_ITEMS).map((item) => {
        const title = [
          `${item.name} · ${categoryLabel(item)}`,
          ...artefactNames(item),
          ...(isConfirmed(item) ? [] : [UNCONFIRMED_HINT]),
        ].join("\n");
        return onOpen ? (
          <button
            key={item.id}
            type="button"
            data-gear-chip={item.id}
            title={title}
            onClick={(event) => {
              event.stopPropagation();
              onOpen(item);
            }}
            className={`${CHIP} cursor-pointer border-0 state-layer`}
          >
            <GearName item={item} />
          </button>
        ) : (
          <span key={item.id} title={title} className={CHIP}>
            <GearName item={item} />
          </span>
        );
      })}
      {rest.length > 0 && (
        <span
          title={rest.map(shortGearName).join(", ")}
          className="px-1 text-body-small whitespace-nowrap text-on-surface-variant"
        >
          ещё {rest.length}
        </span>
      )}
    </div>
  );
}

/** When a player's gear was last confirmed, with a warning if that is long ago. */
export function GearUpdatedAt({ row }: { row: GearState }) {
  const days = row.daysSinceUpdate;
  const isStale = hasStatus(row, "stale");
  return (
    <span
      title={
        days === null
          ? undefined
          : `${days} ${pluralRu(days, DAY_FORMS)} назад${isStale ? `: старше ${STALE_GEAR_DAYS} дней` : ""}`
      }
      className={`font-mono text-body-small whitespace-nowrap ${isStale ? "text-warning" : "text-on-surface-variant"}`}
    >
      <LocalTime value={row.updatedAt} format="date" />
    </span>
  );
}

/** The best of what a player has, with the artefacts that are in their containers. */
export function GearSummary({ row }: { row: GearState }) {
  if (row.gear.length === 0) {
    return (
      <div className="text-body-medium text-on-surface-variant">
        О снаряжении нет данных
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2.5">
      {GEAR_GROUPS.map(({ label, kinds }) => {
        const items = row.gear.filter(({ kind }) => kinds.includes(kind));
        const artefacts = items.slice(0, MAX_ITEMS).flatMap(artefactNames);
        return (
          items.length > 0 && (
            <div key={label}>
              <div className="mb-1 text-label-medium text-on-surface-variant">
                {label}
              </div>
              <GearChips items={items} />
              {artefacts.length > 0 && (
                <div className="mt-1 text-body-small text-on-surface-variant">
                  {artefacts.join(", ")}
                </div>
              )}
            </div>
          )
        );
      })}
      <div className="text-body-small text-on-surface-variant">
        Обновлено <GearUpdatedAt row={row} />
      </div>
    </div>
  );
}
