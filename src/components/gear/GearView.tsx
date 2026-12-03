"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { PlayerTags } from "@/components/members/PlayerTags";
import { TagButton } from "@/components/members/TagButton";
import { TagDialog } from "@/components/members/TagDialog";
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
import { useIsMobile } from "@/lib/use-is-mobile";
import { GEAR_GROUPS, GearChips, GearUpdatedAt } from "./GearChips";
import { GearDetails } from "./GearDetails";
import { GearScreenshots } from "./GearScreenshots";

const HEADER_CELL =
  "h-10 px-3.5 text-[11px] leading-tight font-semibold tracking-[0.1em] text-ink-soft uppercase";
const FIELD =
  "h-8.5 rounded-md border border-solid border-edge-213 bg-surface text-[13.5px] text-ink outline-none focus:border-ink";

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
  /** Only for officers and above. */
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
  const isMobile = useIsMobile();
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
    <div className="flex flex-col gap-3">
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
      {isMobile ? (
        <div className="overflow-hidden rounded-md border border-solid border-line bg-surface">
          {visible.map((row) => (
            <GearCard key={row.uuid} {...rowProps(row)} />
          ))}
          {visible.length === 0 && (
            <div className="p-8 text-center text-sm text-muted">
              {emptyText}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-solid border-line bg-surface">
          <table className="w-full min-w-230 table-fixed border-collapse text-left text-sm">
            <thead className="border-b border-solid border-line bg-head">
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
                    className="p-10 text-center text-sm text-muted"
                  >
                    {emptyText}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <div className="text-[12.5px] leading-[1.45] text-muted">
        Сначала лучшее по уровню улучшения, всё снаряжение игрока — в его
        профиле. Нажмите на предмет, чтобы увидеть характеристики. Броню и
        оружие из операций сайт находит сам раз в сутки, остальное добавляют
        скриншотом или вручную. Знак{" "}
        <span className="font-semibold text-tone-amber-52">?</span> — предмет
        видели только в операции, с тех пор его могли продать или переделать.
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

function FilterButton({
  isSelected,
  onClick,
  children,
}: {
  isSelected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onClick}
      className={`inline-flex h-8 flex-none cursor-pointer items-center gap-1.75 rounded-md border border-solid px-2.75 text-[13px] font-medium ${
        isSelected
          ? "border-ink bg-ink text-on-ink"
          : "border-edge-217 bg-surface text-ink"
      }`}
    >
      {children}
    </button>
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
      className="flex max-w-full scrollbar-none items-center gap-1.5 overflow-x-auto p-px min-[760px]:mr-auto"
    >
      <span className="mr-1 flex-none text-[13px] text-muted">Редкость</span>
      <FilterButton
        isSelected={ranks.length === 0}
        onClick={() => onChange([])}
      >
        Любая
      </FilterButton>
      {options.map(({ id, label, color }) => {
        const isSelected = ranks.includes(id);
        return (
          <FilterButton
            key={id}
            isSelected={isSelected}
            onClick={() =>
              onChange(
                isSelected
                  ? ranks.filter((rank) => rank !== id)
                  : [...ranks, id],
              )
            }
          >
            <span
              className="size-1.75 flex-none rounded-full"
              style={{ backgroundColor: color }}
            />
            {label}
          </FilterButton>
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
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
      <div className="flex max-w-full scrollbar-none gap-1.5 overflow-x-auto p-px">
        {STATUSES.map(({ id, label }) => {
          const isSelected = filter.status === id;
          return (
            <FilterButton
              key={id}
              isSelected={isSelected}
              onClick={() => onChange({ ...filter, status: id })}
            >
              {label}
              <span
                className={`font-jetbrains-mono text-[12px] ${isSelected ? "text-on-ink/62" : "text-muted"}`}
              >
                {rows.filter((row) => hasStatus(row, id)).length}
              </span>
            </FilterButton>
          );
        })}
      </div>

      {onAdd && (
        <button
          type="button"
          data-gear-add
          onClick={onAdd}
          className="h-8.5 cursor-pointer rounded-md border border-solid border-ink bg-ink px-3.5 text-[13px] font-semibold whitespace-nowrap text-on-ink hover:bg-ink-strong min-[760px]:ml-auto"
        >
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
        className={`${FIELD} min-w-0 flex-[1_1_130px] px-2 min-[760px]:max-w-50 min-[760px]:flex-none`}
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
        className={`${FIELD} min-w-0 flex-[1_1_130px] px-2 min-[760px]:flex-none`}
      >
        {MIN_LEVELS.map(({ level, label }) => (
          <option key={level} value={level}>
            {label}
          </option>
        ))}
      </select>
      <input
        value={filter.query}
        onChange={(event) => onChange({ ...filter, query: event.target.value })}
        placeholder="Ник, пометка, предмет"
        aria-label="Поиск по нику, пометке или предмету"
        className={`${FIELD} max-w-70 min-w-0 flex-[1_1_140px] px-2.5 placeholder:text-dim-179`}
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
      className={`group h-10.5 cursor-pointer border-t border-solid border-line-soft hover:bg-alt-250 ${isMe ? "bg-tone-lime-975" : ""}`}
    >
      <td className="px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            title={RANK_BY_ID[row.rank]?.label}
            className="size-1.75 flex-none rounded-full"
            style={{
              backgroundColor: RANK_BY_ID[row.rank]?.color ?? "var(--muted)",
            }}
          />
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <Link
              href={href}
              onClick={(event) => event.stopPropagation()}
              className={`max-w-full truncate text-ink no-underline ${isMe ? "font-bold" : "font-semibold"}`}
            >
              {row.name}
            </Link>
            <PlayerTags tags={row.tags} />
            {onEditTags && (
              <TagButton name={row.name} isInTable onClick={onEditTags} />
            )}
          </span>
        </div>
      </td>
      {row.gear.length === 0 ? (
        <td colSpan={GEAR_GROUPS.length} className="px-3.5 text-muted">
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
      className={`-mt-px flex cursor-pointer flex-col gap-2 border-t border-solid border-line-soft px-3.5 py-3 ${isMe ? "bg-tone-lime-975" : ""}`}
    >
      <span className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <Link
            href={href}
            onClick={(event) => event.stopPropagation()}
            className={`max-w-full truncate text-[15px] text-ink no-underline ${isMe ? "font-bold" : "font-semibold"}`}
          >
            {row.name}
          </Link>
          <PlayerTags tags={row.tags} />
          {onEditTags && <TagButton name={row.name} onClick={onEditTags} />}
        </span>
        <GearUpdatedAt row={row} />
      </span>
      {GEAR_GROUPS.map(({ label, kinds }) => {
        const items = row.gear.filter(({ kind }) => kinds.includes(kind));
        return (
          items.length > 0 && (
            <GearChips key={label} items={items} onOpen={onOpen} />
          )
        );
      })}
      {row.gear.length === 0 && (
        <span className="text-[13px] text-muted">
          {isMe ? "Добавьте своё снаряжение" : "Нет данных"}
        </span>
      )}
    </div>
  );
}
