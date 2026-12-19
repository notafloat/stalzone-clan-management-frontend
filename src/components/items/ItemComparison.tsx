"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Panel } from "@/components/clan/Panel";
import { DamageChart } from "@/components/gear/DamageChart";
import { GearIcon } from "@/components/gear/GearIcon";
import { useItemStatsOf } from "@/components/gear/use-item-stats";
import { isArtefact, QUALITIES, type AuctionItem } from "@/lib/auction/auction";
import { classLabel } from "@/lib/auction/groups";
import { qualityRange, rowAtQuality } from "@/lib/gear/artefact-quality";
import {
  compareHref,
  compareStats,
  MAX_COMPARED,
  type ComparedSection,
} from "@/lib/gear/compare";
import {
  canUpgrade,
  gearKind,
  itemStatsPath,
  MAX_GEAR_LEVEL,
  rankLabel,
} from "@/lib/gear/gear";
import { damageCurve } from "@/lib/gear/damage";
import type { ItemStats, StatRow } from "@/lib/gear/item-stats";
import { saveCompared } from "@/lib/gear/use-compare-list";
import { AddComparedItem } from "./AddComparedItem";
import { PLACES } from "./places";

type Option = { value: number; label: string };

const LEVELS: Option[] = Array.from(
  { length: MAX_GEAR_LEVEL + 1 },
  (_, level) => ({ value: level, label: `+${level}` }),
);
const GRADES: Option[] = QUALITIES.map(({ quality, label }) => {
  const { from, to } = qualityRange(quality);
  return { value: quality, label: `${label} · ${from}–${to}%` };
});

/** A setting for all the items, and for those that have their own. */
type Setting = { all: number; own: Record<string, number> };

const NO_SETTING: Setting = { all: 0, own: {} };

const valueFor = ({ all, own }: Setting, id: string) => own[id] ?? all;

const withOwn = (setting: Setting, id: string, value: number): Setting => ({
  ...setting,
  own: { ...setting.own, [id]: value },
});

const hasLevels = (item: AuctionItem) => {
  const kind = gearKind(item.category);
  return isArtefact(item) || (kind !== null && canUpgrade(kind));
};

/** Rows keep their labels, so that artefacts of different grades line up. */
function atQuality(row: StatRow, quality: number): StatRow {
  const changed = rowAtQuality(row, quality);
  return changed.label === row.label
    ? changed
    : { ...row, value: `${row.value} (у белого)` };
}

const statsAtQuality = (stats: ItemStats, quality: number): ItemStats => ({
  ...stats,
  sections: stats.sections.map((section) => ({
    ...section,
    rows: section.rows.map((row) => atQuality(row, quality)),
  })),
});

export function ItemComparison({
  items,
  others,
}: {
  items: AuctionItem[];
  /** What else could be compared with them, the most similar first. */
  others: AuctionItem[];
}) {
  const [levels, setLevels] = useState(NO_SETTING);
  const [grades, setGrades] = useState(NO_SETTING);
  const [onlyDifferent, setOnlyDifferent] = useState(false);
  const [withDetails, setWithDetails] = useState(false);

  const ids = items.map(({ id }) => id);
  // Buttons elsewhere go on from the comparison seen last.
  useEffect(() => saveCompared(items), [items]);
  // Each keeps its colour in the chart when another is taken away.
  const [slots, setSlots] = useState<(string | null)[]>(ids);
  if (ids.some((id) => !slots.includes(id))) {
    const added = ids.filter((id) => !slots.includes(id));
    const kept = Array.from({ length: MAX_COMPARED }, (_, i) =>
      slots[i] && ids.includes(slots[i]) ? slots[i] : null,
    );
    setSlots(kept.map((id) => id ?? added.shift() ?? null));
  }
  const withLevels = hasLevels(items[0]);
  const withGrades = isArtefact(items[0]);
  const loaded = useItemStatsOf(
    items.map((item) => ({
      id: item.id,
      path: itemStatsPath(item, withLevels ? valueFor(levels, item.id) : 0),
    })),
  );
  const areReady = loaded.every(({ stats, hasFailed }) => stats || hasFailed);
  const hasDetails = loaded.some(({ stats }) => stats?.details.length);

  const sections = areReady
    ? compareStats(
        loaded.map(({ stats }, i) =>
          stats && withGrades
            ? statsAtQuality(stats, valueFor(grades, ids[i]))
            : stats,
        ),
        { withDetails },
      )
    : [];
  const shown = sections
    .map(({ title, rows }) => ({
      title,
      rows: rows.filter(({ isSame }) => !onlyDifferent || !isSame),
    }))
    .filter(({ rows }) => rows.length > 0);

  const weapons = loaded.flatMap(({ stats }, i) => {
    const curve = stats && damageCurve(stats);
    const { id, name } = items[i];
    return curve ? [{ id, name, curve, slot: slots.indexOf(id) }] : [];
  });

  function emptyText() {
    if (!areReady) return "Загружаю характеристики…";
    if (loaded.every(({ hasFailed }) => hasFailed)) {
      return "Характеристики из базы игры сейчас недоступны";
    }
    return sections.length > 0
      ? "Все характеристики одинаковые"
      : "У этих предметов нет характеристик";
  }

  return (
    <>
      {items.length < MAX_COMPARED && others.length > 0 && (
        <AddComparedItem ids={ids} others={others} />
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {withGrades && items.length > 1 && (
          <SettingSelect
            label="Качество всех"
            setting={grades}
            ids={ids}
            options={GRADES}
            onChange={setGrades}
          />
        )}
        {withLevels && items.length > 1 && (
          <SettingSelect
            label="Заточка всех"
            setting={levels}
            ids={ids}
            options={LEVELS}
            onChange={setLevels}
          />
        )}
        {items.length > 1 && (
          <Checkbox isChecked={onlyDifferent} onChange={setOnlyDifferent}>
            Только различия
          </Checkbox>
        )}
        {hasDetails && (
          <Checkbox isChecked={withDetails} onChange={setWithDetails}>
            Все свойства
          </Checkbox>
        )}
      </div>
      <div className="relative overflow-x-auto rounded-md border border-solid border-line bg-surface">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-solid border-line align-top">
              <th className="sticky left-0 z-1 w-55 min-w-28 bg-surface p-3 text-left text-[12px] font-medium text-muted">
                <span className="sr-only">Характеристика</span>
              </th>
              {items.map((item) => (
                <th
                  key={item.id}
                  scope="col"
                  className="min-w-37 p-3 text-left font-normal"
                >
                  <ItemHead
                    item={item}
                    removeHref={
                      items.length > 1
                        ? compareHref(ids.filter((id) => id !== item.id))
                        : null
                    }
                  >
                    {withGrades && (
                      <OptionSelect
                        label={`Качество: ${item.name}`}
                        value={valueFor(grades, item.id)}
                        options={GRADES}
                        onChange={(value) =>
                          setGrades(withOwn(grades, item.id, value))
                        }
                      />
                    )}
                    {withLevels && (
                      <OptionSelect
                        label={`Заточка: ${item.name}`}
                        value={valueFor(levels, item.id)}
                        options={LEVELS}
                        onChange={(value) =>
                          setLevels(withOwn(levels, item.id, value))
                        }
                      />
                    )}
                  </ItemHead>
                </th>
              ))}
            </tr>
          </thead>
          <ComparedRows sections={shown} columns={loaded} />
        </table>
        {shown.length === 0 && (
          <div role="status" className="p-6 text-center text-[13px] text-muted">
            {emptyText()}
          </div>
        )}
      </div>
      <p className="m-0 max-w-[90ch] text-[12.5px] leading-[1.45] text-muted">
        {items.length > 1 &&
          "Зелёным отмечено лучшее значение в строке, красным — худшее, жёлтым — промежуточные. Где значения равны или неясно, что лучше, цвета нет. "}
        {withGrades &&
          "Качества выше белого посчитаны по формуле, которую вывели игроки; диапазоны сравниваются по середине. Дополнительные свойства за +5, +10 и +15 здесь не показаны, они есть на странице артефакта."}
      </p>
      {weapons.length > 0 && (
        <Panel title="Урон на дистанции" className="">
          <div className="px-4 py-3.5">
            <DamageChart weapons={weapons} />
          </div>
        </Panel>
      )}
    </>
  );
}

function ComparedRows({
  sections,
  columns,
}: {
  sections: ComparedSection[];
  columns: { isCurrent: boolean; hasFailed: boolean }[];
}) {
  return (
    <tbody>
      {sections.map(({ title, rows }, i) => (
        <Fragment key={i}>
          {title && (
            <tr>
              <th
                scope="colgroup"
                colSpan={columns.length + 1}
                className="bg-head px-3 py-1.5 text-left text-[12px] font-semibold text-ink-strong"
              >
                <span className="sticky left-3">{title}</span>
              </th>
            </tr>
          )}
          {rows.map(({ label, values, places }) => (
            <tr
              key={label}
              data-stat={label}
              className="border-b border-solid border-line-soft last:border-b-0"
            >
              <th
                scope="row"
                className="sticky left-0 z-1 max-w-55 bg-surface px-3 py-1.5 text-left font-normal text-ink-soft"
              >
                {label}
              </th>
              {values.map((value, column) => {
                const { isCurrent, hasFailed } = columns[column];
                const place = places[column];
                return (
                  <td
                    key={column}
                    className={`px-3 py-1.5 font-jetbrains-mono text-[12.5px] ${
                      place
                        ? PLACES[place].className
                        : value === null
                          ? "text-muted"
                          : "text-ink"
                    } ${isCurrent ? "" : "opacity-50"}`}
                  >
                    {hasFailed ? "?" : (value ?? "—")}
                    {place && (
                      <span className="sr-only"> ({PLACES[place].label})</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </Fragment>
      ))}
    </tbody>
  );
}

function ItemHead({
  item,
  removeHref,
  children,
}: {
  item: AuctionItem;
  /** Null if it's the only one. */
  removeHref: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <GearIcon item={item} size={44} />
        {removeHref && (
          <Link
            href={removeHref}
            replace
            scroll={false}
            prefetch={false}
            aria-label={`Убрать: ${item.name}`}
            className="flex size-7 items-center justify-center rounded-md text-[16px] text-muted no-underline hover:bg-hover hover:text-ink"
          >
            ×
          </Link>
        )}
      </div>
      <div>
        <Link
          href={`/items/${item.id}`}
          prefetch={false}
          className="text-[14px] leading-tight font-semibold text-ink no-underline hover:underline"
        >
          {item.name}
        </Link>
        <div className="mt-0.5 text-[12px] text-muted">
          {[
            classLabel(item.category),
            item.rank !== "DEFAULT" && rankLabel(item.rank),
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </div>
      {children}
    </div>
  );
}

function OptionSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  /** Null if the items differ. */
  value: number | null;
  options: Option[];
  onChange: (value: number) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(event) => onChange(Number(event.target.value))}
      className="h-8 w-fit max-w-full rounded-[5px] border border-solid border-edge-217 bg-surface px-1.5 text-[13px] text-ink"
    >
      {value === null && (
        <option value="" disabled>
          разное
        </option>
      )}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Sets it for all the items at once. */
function SettingSelect({
  label,
  setting,
  ids,
  options,
  onChange,
}: {
  label: string;
  setting: Setting;
  ids: string[];
  options: Option[];
  onChange: (setting: Setting) => void;
}) {
  const [first, ...rest] = ids.map((id) => valueFor(setting, id));
  return (
    <div className="flex items-center gap-2 text-[12.5px] text-muted">
      <span aria-hidden>{label}</span>
      <OptionSelect
        label={label}
        value={rest.every((value) => value === first) ? first : null}
        options={options}
        onChange={(all) => onChange({ all, own: {} })}
      />
    </div>
  );
}

function Checkbox({
  isChecked,
  onChange,
  children,
}: {
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
  children: string;
}) {
  return (
    <label className="flex h-8 cursor-pointer items-center gap-2 text-[13px] text-ink-soft">
      <input
        type="checkbox"
        checked={isChecked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-ink"
      />
      {children}
    </label>
  );
}
