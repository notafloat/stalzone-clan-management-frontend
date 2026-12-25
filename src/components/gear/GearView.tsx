"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PlayerTags } from "@/components/members/PlayerTags";
import { RankIcon } from "@/components/members/RankBadge";
import { TagButton } from "@/components/members/TagButton";
import { TagDialog } from "@/components/members/TagDialog";
import { FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { ADD } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/SearchField";
import { button, CHIP_ROW, TEXT_FIELD } from "@/components/ui/styles";
import {
  filterGear,
  hasStatus,
  NO_GEAR_FILTER,
  type GearFilter,
  type GearRow,
} from "@/lib/gear/clan-gear";
import {
  categoryLabel,
  GEAR_KINDS,
  GEAR_RANKS,
  type GearKind,
  type PlayerGear,
} from "@/lib/gear/gear";
import { playerPath, RANK_BY_ID } from "@/lib/members/members";
import { knownTags } from "@/lib/members/tags";
import { useMediaQuery } from "@/lib/use-media-query";
import { GEAR_GROUPS, GearChips, GearUpdatedAt } from "./GearChips";
import { GearDetails } from "./GearDetails";
import { GearScreenshots } from "./GearScreenshots";

const HEADER_CELL = "h-12 px-3.5 text-label-medium text-on-surface-variant";
const FIELD = `${TEXT_FIELD} h-10 px-3`;

const STATUSES: { id: GearFilter["status"]; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "unconfirmed", label: "Не подтверждено" },
  { id: "confirmed", label: "Подтверждено" },
  { id: "missing", label: "Нет данных" },
  { id: "stale", label: "Давно не обновляли" },
];

/** The kinds that have several classes. */
const WHOLE_KINDS: Partial<Record<GearKind, string>> = {
  armor: "Вся броня",
  weapon: "Всё оружие",
};

const MIN_LEVELS = [
  { level: 0, label: "Любой уровень" },
  { level: 5, label: "от +5" },
  { level: 10, label: "от +10" },
  { level: 15, label: "+15" },
];

type OpenedItem = { player: GearRow; item: PlayerGear };

type RowProps = {
  row: GearRow;
  isMe: boolean;
  onOpen: (item: PlayerGear) => void;
  /** Only for those with access to tags. */
  onEditTags?: () => void;
};

export function GearView({
  rows,
  me,
  editable,
  canEditTags,
}: {
  rows: GearRow[];
  me: string;
  /** The players whose gear this viewer may change. */
  editable: { uuid: string; name: string }[];
  canEditTags: boolean;
}) {
  const [filter, setFilter] = useState(NO_GEAR_FILTER);
  const [isAdding, setIsAdding] = useState(false);
  const [opened, setOpened] = useState<OpenedItem | null>(null);
  const [tagged, setTagged] = useState<GearRow | null>(null);
  // The table needs a `large` window.
  const hasTable = useMediaQuery("(width >= 1200px)", true);
  const visible = useMemo(() => filterGear(rows, filter), [rows, filter]);
  const emptyText =
    rows.length === 0 ? "В клане пока никого нет" : "Никого не нашли";
  const rowProps = (row: GearRow): RowProps => ({
    row,
    isMe: row.name === me,
    onOpen: (item) => setOpened({ player: row, item }),
    onEditTags: canEditTags ? () => setTagged(row) : undefined,
  });

  return (
    <div className="flex flex-col gap-4">
      <GearFilterBar
        rows={rows}
        filter={filter}
        onChange={setFilter}
        onAdd={editable.length > 0 ? () => setIsAdding(true) : undefined}
      />
      {isAdding && (
        <GearScreenshots
          players={editable}
          fallbackUuid={editable.length === 1 ? editable[0].uuid : undefined}
          knownGear={Object.fromEntries(
            rows.map(({ uuid, gear }) => [uuid, gear]),
          )}
          onClose={() => setIsAdding(false)}
        />
      )}
      {!hasTable ? (
        <div className="overflow-hidden rounded-md bg-surface-container-low">
          {visible.map((row) => (
            <GearCard key={row.uuid} {...rowProps(row)} />
          ))}
          {visible.length === 0 && (
            <div className="p-8 text-center text-body-medium text-on-surface-variant">
              {emptyText}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md bg-surface-container-low">
          <table className="w-full min-w-230 table-fixed border-collapse text-left text-body-medium">
            <thead className="bg-surface-container">
              <tr>
                <th scope="col" className={HEADER_CELL}>
                  Ник
                </th>
                {GEAR_GROUPS.map(({ label, columnClass }) => (
                  <th
                    key={label}
                    scope="col"
                    className={`${HEADER_CELL} ${columnClass}`}
                  >
                    {label}
                  </th>
                ))}
                <th scope="col" className={`${HEADER_CELL} w-32`}>
                  Обновлено
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <GearTableRow key={row.uuid} {...rowProps(row)} />
              ))}
              {visible.length === 0 && (
                <tr>
                  <td
                    colSpan={GEAR_GROUPS.length + 2}
                    className="p-10 text-center text-body-medium text-on-surface-variant"
                  >
                    {emptyText}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <div className="text-body-small text-on-surface-variant">
        Сначала лучшее по уровню улучшения, всё снаряжение игрока — в его
        профиле. Нажмите на предмет, чтобы увидеть характеристики. Броню и
        оружие из операций сайт находит сам раз в сутки, остальное добавляют
        скриншотом или вручную. Знак{" "}
        <span className="font-medium text-warning">?</span> — предмет видели
        только в операции, с тех пор его могли продать или переделать.
      </div>
      {opened && (
        <GearDetails
          {...opened}
          canEdit={editable.some(({ uuid }) => uuid === opened.player.uuid)}
          onClose={() => setOpened(null)}
        />
      )}
      {tagged && (
        <TagDialog
          name={tagged.name}
          tags={tagged.tags}
          known={knownTags(rows)}
          onClose={() => setTagged(null)}
        />
      )}
    </div>
  );
}

/** Several ranks can be chosen at once. */
function RankFilter({
  rows,
  ranks,
  onChange,
}: {
  rows: GearRow[];
  ranks: string[];
  onChange: (ranks: string[]) => void;
}) {
  const options = useMemo(() => {
    const found = new Set(
      rows.flatMap(({ gear }) => gear.map(({ rank }) => rank)),
    );
    return GEAR_RANKS.filter(({ id }) => found.has(id)).toReversed();
  }, [rows]);
  if (options.length < 2) return null;

  return (
    <div
      role="group"
      aria-label="Редкость"
      className={`${CHIP_ROW} large:mr-auto`}
    >
      <span className="mr-1 flex-none text-body-medium text-on-surface-variant">
        Редкость
      </span>
      <FilterChip isSelected={ranks.length === 0} onClick={() => onChange([])}>
        Любая
      </FilterChip>
      {options.map(({ id, label, color }) => {
        const isSelected = ranks.includes(id);
        return (
          <FilterChip
            key={id}
            icon={
              <span
                className="mx-1 size-2 flex-none rounded-full"
                style={{ backgroundColor: color }}
              />
            }
            isSelected={isSelected}
            onClick={() =>
              onChange(
                isSelected
                  ? ranks.filter((rank) => rank !== id)
                  : [...ranks, id],
              )
            }
          >
            {label}
          </FilterChip>
        );
      })}
    </div>
  );
}

function GearFilterBar({
  rows,
  filter,
  onChange,
  onAdd,
}: {
  /** Everyone, so that the counts stay stable. */
  rows: GearRow[];
  filter: GearFilter;
  onChange: (filter: GearFilter) => void;
  onAdd?: () => void;
}) {
  const classes = useMemo(() => {
    const found = new Map<string, PlayerGear>();
    for (const { gear } of rows) {
      for (const item of gear) found.set(item.category, item);
    }
    return [...found.values()]
      .map((item) => ({ ...item, label: categoryLabel(item) }))
      .sort((a, b) => a.label.localeCompare(b.label, "ru"));
  }, [rows]);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div role="group" aria-label="Подтверждено ли" className={CHIP_ROW}>
        {STATUSES.map(({ id, label }) => (
          <FilterChip
            key={id}
            count={rows.filter((row) => hasStatus(row, id)).length}
            isSelected={filter.status === id}
            onClick={() => onChange({ ...filter, status: id })}
          >
            {label}
          </FilterChip>
        ))}
      </div>

      {onAdd && (
        <button
          type="button"
          data-gear-add
          onClick={onAdd}
          className={`${button("filled")} large:ml-auto`}
        >
          <Icon path={ADD} size={18} />
          Добавить скриншоты
        </button>
      )}
      <RankFilter
        rows={rows}
        ranks={filter.ranks}
        onChange={(ranks) => onChange({ ...filter, ranks })}
      />

      <select
        value={filter.category}
        aria-label="Класс снаряжения"
        onChange={(event) =>
          onChange({ ...filter, category: event.target.value })
        }
        className={`${FIELD} min-w-0 flex-[1_1_130px] expanded:max-w-50 expanded:flex-none`}
      >
        <option value="">Любой класс</option>
        {GEAR_KINDS.map(({ id, label }) => {
          const options = classes.filter(({ kind }) => kind === id);
          return (
            options.length > 0 && (
              <optgroup key={id} label={label}>
                {WHOLE_KINDS[id] && (
                  <option value={id}>{WHOLE_KINDS[id]}</option>
                )}
                {options.map(({ category, label }) => (
                  <option key={category} value={category}>
                    {label}
                  </option>
                ))}
              </optgroup>
            )
          );
        })}
      </select>
      <select
        value={filter.minLevel}
        aria-label="Уровень улучшения"
        onChange={(event) =>
          onChange({ ...filter, minLevel: Number(event.target.value) })
        }
        className={`${FIELD} min-w-0 flex-[1_1_130px] expanded:flex-none`}
      >
        {MIN_LEVELS.map(({ level, label }) => (
          <option key={level} value={level}>
            {label}
          </option>
        ))}
      </select>
      <SearchField
        label="Ник, пометка, предмет"
        value={filter.query}
        onChange={(query) => onChange({ ...filter, query })}
        className="medium:max-w-70"
      />
    </div>
  );
}

const gearPath = (name: string) => `${playerPath(name)}#gear`;

function GearTableRow({ row, isMe, onOpen, onEditTags }: RowProps) {
  const router = useRouter();
  const href = gearPath(row.name);
  return (
    <tr
      data-player={row.name}
      onClick={() => router.push(href)}
      className={`group h-12 cursor-pointer border-t border-solid border-outline-variant/50 state-layer ${isMe ? "bg-mine" : ""}`}
    >
      <td className="px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span title={RANK_BY_ID[row.rank]?.label} className="flex-none">
            <RankIcon rank={row.rank} />
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <Link
              href={href}
              onClick={(event) => event.stopPropagation()}
              className={`max-w-full truncate text-on-surface no-underline ${isMe ? "font-bold" : "font-medium"}`}
            >
              {row.name}
            </Link>
            <PlayerTags tags={row.tags} />
          </span>
          {onEditTags && (
            <TagButton name={row.name} isInTable onClick={onEditTags} />
          )}
        </div>
      </td>
      {row.gear.length === 0 ? (
        <td
          colSpan={GEAR_GROUPS.length}
          className="px-3.5 text-on-surface-variant"
        >
          {isMe ? "Добавьте своё снаряжение" : "Нет данных"}
        </td>
      ) : (
        GEAR_GROUPS.map(({ label, kinds }) => (
          <td key={label} className="px-3 py-2">
            <GearChips
              items={row.gear.filter(({ kind }) => kinds.includes(kind))}
              onOpen={onOpen}
            />
          </td>
        ))
      )}
      <td className="px-3.5 py-2">
        <GearUpdatedAt row={row} />
      </td>
    </tr>
  );
}

function GearCard({ row, isMe, onOpen, onEditTags }: RowProps) {
  const router = useRouter();
  const href = gearPath(row.name);
  return (
    <div
      data-player={row.name}
      onClick={() => router.push(href)}
      className={`-mt-px flex cursor-pointer flex-col gap-2 border-t border-solid border-outline-variant/50 state-layer px-4 py-3 ${isMe ? "bg-mine" : ""}`}
    >
      <span className="flex items-center gap-2">
        <span title={RANK_BY_ID[row.rank]?.label} className="flex-none">
          <RankIcon rank={row.rank} />
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <Link
            href={href}
            onClick={(event) => event.stopPropagation()}
            className={`max-w-full truncate text-body-large text-on-surface no-underline ${isMe ? "font-bold" : "font-medium"}`}
          >
            {row.name}
          </Link>
          <PlayerTags tags={row.tags} />
          {onEditTags && <TagButton name={row.name} onClick={onEditTags} />}
        </span>
        <GearUpdatedAt row={row} />
      </span>
      {row.gear.length === 0 ? (
        <span className="text-body-medium text-on-surface-variant">
          {isMe ? "Добавьте своё снаряжение" : "Нет данных"}
        </span>
      ) : (
        <div className="flex flex-col gap-2 medium:flex-row medium:flex-wrap">
          {GEAR_GROUPS.map(({ label, kinds }) => {
            const items = row.gear.filter(({ kind }) => kinds.includes(kind));
            return (
              items.length > 0 && (
                <GearChips key={label} items={items} onOpen={onOpen} />
              )
            );
          })}
        </div>
      )}
    </div>
  );
}
