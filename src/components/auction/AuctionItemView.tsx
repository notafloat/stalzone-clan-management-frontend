"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { syncAuctionItem, type AuctionSyncResult } from "@/app/auction/actions";
import { Panel, PanelAsideText } from "@/components/clan/Panel";
import {
  formatPrice,
  levelOf,
  PERIODS,
  QUALITIES,
  type AuctionDay,
  type AuctionLot,
  type Period,
} from "@/lib/auction/auction";
import { MAX_GEAR_LEVEL } from "@/lib/gear/gear";
import { PriceChart, SalesChart, type ChartDay } from "./AuctionCharts";
import { AuctionLots } from "./AuctionLots";

const DAY_MS = 24 * 60 * 60 * 1000;

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/** "2026-12-19" → "19.12" */
const dayLabel = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  });

function Toggle<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex flex-wrap gap-0.5 rounded-md border border-solid border-line bg-surface p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={`flex h-7.5 cursor-pointer items-center gap-1.5 rounded-[5px] border-0 px-2.5 text-[13px] ${
            option.value === value
              ? "bg-tone-lime-93 font-semibold text-ink"
              : "bg-transparent font-medium text-ink-soft"
          }`}
        >
          {option.color && (
            <span
              className="size-2 flex-none rounded-full"
              style={{ backgroundColor: option.color }}
            />
          )}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Null is all of them. */
function QualityToggle({
  label,
  quality,
  onChange,
}: {
  label: string;
  quality: number | null;
  onChange: (quality: number | null) => void;
}) {
  return (
    <Toggle<number | -1>
      label={label}
      options={[
        { value: -1, label: "Все" },
        ...QUALITIES.map(({ quality, label, color }) => ({
          value: quality,
          label,
          color,
        })),
      ]}
      value={quality ?? -1}
      onChange={(value) => onChange(value === -1 ? null : value)}
    />
  );
}

type Levels = { from: number; to: number };
const ANY_LEVEL: Levels = { from: 0, to: MAX_GEAR_LEVEL };
const LEVELS = Array.from({ length: MAX_GEAR_LEVEL + 1 }, (_, level) => level);

/** From one upgrade level to another. Both the same is just that one. */
function LevelFilter({
  levels: { from, to },
  onChange,
}: {
  levels: Levels;
  onChange: (levels: Levels) => void;
}) {
  const select = (
    label: string,
    value: number,
    toLevels: (level: number) => Levels,
  ) => (
    <label className="flex items-center gap-2">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(toLevels(Number(event.target.value)))}
        aria-label={`Заточка ${label}`}
        className="h-8 rounded-md border border-solid border-edge-217 bg-surface px-1.5 font-jetbrains-mono text-[13px] text-ink outline-none focus:border-ink"
      >
        {LEVELS.map((level) => (
          <option key={level} value={level}>
            +{level}
          </option>
        ))}
      </select>
    </label>
  );
  const shortcuts = [
    { label: "Любая", levels: ANY_LEVEL },
    { label: "Без заточки", levels: { from: 0, to: 0 } },
    { label: "+15", levels: { from: MAX_GEAR_LEVEL, to: MAX_GEAR_LEVEL } },
  ];
  return (
    <div
      role="group"
      aria-label="Заточка лотов"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted"
    >
      Заточка
      {select("от", from, (level) => ({
        from: level,
        to: Math.max(level, to),
      }))}
      {select("до", to, (level) => ({
        from: Math.min(from, level),
        to: level,
      }))}
      <div className="flex flex-wrap gap-1.5">
        {shortcuts.map(({ label, levels }) => (
          <button
            key={label}
            type="button"
            aria-pressed={levels.from === from && levels.to === to}
            onClick={() => onChange(levels)}
            className="h-8 cursor-pointer rounded-md border border-solid border-line bg-surface px-2.5 text-[13px] text-ink-soft hover:bg-hover aria-pressed:border-ink aria-pressed:text-ink"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="flex min-w-0 flex-[1_1_150px] flex-col gap-1 rounded-md border border-solid border-line bg-surface px-4 py-3">
      <span className="text-[11px] font-semibold tracking-[0.1em] text-ink-soft uppercase">
        {label}
      </span>
      <span className="font-jetbrains-mono text-[20px] font-semibold text-ink">
        {value}
      </span>
      {note && <span className="text-[12px] text-muted">{note}</span>}
    </div>
  );
}

function DayTable({ days }: { days: ChartDay[] }) {
  const cell = "h-8.5 px-3 font-jetbrains-mono text-[13px] whitespace-nowrap";
  const head =
    "h-9 px-3 text-left text-[11px] font-semibold tracking-[0.1em] whitespace-nowrap text-ink-soft uppercase";
  return (
    <div className="max-h-120 overflow-auto">
      <table className="w-full border-collapse">
        <thead className="sticky top-0 bg-surface">
          <tr className="border-b border-solid border-line">
            <th className={head}>День</th>
            <th className={head}>Медиана за шт.</th>
            <th className={head}>Минимум за шт.</th>
            <th className={head}>Продаж</th>
            <th className={head}>Продано штук</th>
          </tr>
        </thead>
        <tbody>
          {[...days].reverse().map((day) => (
            <tr
              key={day.day}
              className="border-b border-solid border-line last:border-b-0"
            >
              <td className={`${cell} text-ink`}>{day.label}</td>
              {day.sales === null ? (
                <td colSpan={4} className={`${cell} font-golos text-muted`}>
                  история ещё не собрана
                </td>
              ) : (
                <>
                  <td className={`${cell} text-ink`}>
                    {day.median === null ? "—" : formatPrice(day.median)}
                  </td>
                  <td className={`${cell} text-ink-soft`}>
                    {day.min === null ? "—" : formatPrice(day.min)}
                  </td>
                  <td className={`${cell} text-ink-soft`}>{day.sales}</td>
                  <td className={`${cell} text-ink-soft`}>{day.amount}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The median of all of a period's sales can't be had from the days', so it's weighted by sales. */
function periodSummary(days: ChartDay[]) {
  let sales = 0;
  let weighted = 0;
  let min: number | null = null;
  for (const day of days) {
    if (!day.sales || day.median === null || day.min === null) continue;
    sales += day.sales;
    weighted += day.median * day.sales;
    min = min === null ? day.min : Math.min(min, day.min);
  }
  return { sales, average: sales > 0 ? weighted / sales : null, min };
}

export function AuctionItemView({
  itemId,
  isArtefact,
  today,
  days,
  coveredFrom,
  isComplete,
  hasSynced,
  lots,
  lotCount,
  lotsAt,
  renderedAt,
  characteristics,
}: {
  itemId: string;
  isArtefact: boolean;
  /** In Moscow, as all days are. */
  today: string;
  days: AuctionDay[];
  /** The first day whose sales are all stored. Null if none are. */
  coveredFrom: string | null;
  isComplete: boolean;
  hasSynced: boolean;
  lots: AuctionLot[];
  lotCount: number;
  lotsAt: string | null;
  renderedAt: string;
  /** Between the charts and the lots. */
  characteristics: ReactNode;
}) {
  const [period, setPeriod] = useState<Period>(30);
  const [quality, setQuality] = useState<number | null>(null);
  const [lotQuality, setLotQuality] = useState<number | null>(null);
  const [levels, setLevels] = useState(ANY_LEVEL);
  const [view, setView] = useState<"chart" | "table">("chart");
  const [hovered, setHovered] = useState<number | null>(null);
  const [syncResult, setSyncResult] = useState<AuctionSyncResult | null>(null);
  const [isSyncing, startSync] = useTransition();
  const hasStarted = useRef(false);

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    startSync(async () => {
      setSyncResult(
        await syncAuctionItem(itemId).catch(() => "failed" as const),
      );
    });
  }, [itemId]);

  const byDay = new Map(
    days.filter((d) => d.quality === quality).map((d) => [d.day, d]),
  );
  const chartDays: ChartDay[] = Array.from({ length: period }, (_, i) => {
    const day = addDays(today, i + 1 - period);
    const row = byDay.get(day);
    const isCovered =
      row !== undefined || (coveredFrom !== null && day >= coveredFrom);
    return {
      day,
      label: dayLabel(day),
      median: row?.median ?? null,
      min: row?.min ?? null,
      sales: isCovered ? (row?.sales ?? 0) : null,
      amount: isCovered ? (row?.amount ?? 0) : null,
    };
  });
  const summary = periodSummary(chartDays);
  const ofQuality =
    quality === null ? lots : lots.filter((lot) => lot.quality === quality);
  const shownLots = lots.filter(
    (lot) =>
      (lotQuality === null || lot.quality === lotQuality) &&
      levelOf(lot) >= levels.from &&
      levelOf(lot) <= levels.to,
  );
  const cheapest = ofQuality.reduce<number | null>((best, lot) => {
    if (lot.buyoutPrice === null) return best;
    const unit = lot.buyoutPrice / lot.amount;
    return best === null || unit < best ? unit : best;
  }, null);
  const firstShown = chartDays[0].day;
  const isPartial = coveredFrom === null || coveredFrom > firstShown;
  const status = isSyncing ? "pending" : syncResult;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted">
        <span className="flex items-center gap-2" role="status">
          <span
            className={`size-2 rounded-full ${
              status === "failed"
                ? "bg-tone-red-55"
                : status === "pending"
                  ? "animate-pulse bg-edge-207"
                  : "bg-tone-green-52"
            }`}
          />
          {status === "pending"
            ? "Загружаю новые сделки и лоты…"
            : [
                status === "failed" &&
                  "API игры не ответило, показаны сохранённые данные",
                lotsAt && `данные на ${timeLabel(lotsAt)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
        </span>
        {isPartial && hasSynced && (
          <span>
            {coveredFrom === null
              ? "Продаж пока не сохранено."
              : isComplete
                ? `Раньше ${dayLabel(coveredFrom)} сделок нет или они уже не хранятся.`
                : `История собрана с ${dayLabel(coveredFrom)}. Более старые дни трекер докачивает сам.`}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Toggle
          label="Период"
          options={PERIODS.map((p) => ({ value: p, label: `${p} дней` }))}
          value={period}
          onChange={setPeriod}
        />
        {isArtefact && (
          <QualityToggle
            label="Редкость"
            quality={quality}
            onChange={(next) => {
              setQuality(next);
              // The lots follow, and can then be set apart.
              setLotQuality(next);
            }}
          />
        )}
        <div className="ml-auto">
          <Toggle
            label="Вид"
            options={[
              { value: "chart", label: "График" },
              { value: "table", label: "Таблица" },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Stat
          label="Средняя цена за шт."
          value={summary.average === null ? "—" : formatPrice(summary.average)}
          note={`медианы дней за ${period} дн., по числу продаж`}
        />
        <Stat
          label="Минимум за шт."
          value={summary.min === null ? "—" : formatPrice(summary.min)}
          note={`за ${period} дн.`}
        />
        <Stat
          label="Продаж"
          value={summary.sales.toLocaleString("ru-RU")}
          note={`за ${period} дн.`}
        />
        <Stat
          label="Дешевле всего сейчас"
          value={cheapest === null ? "—" : formatPrice(cheapest)}
          note={`выкуп за шт., лотов ${quality === null ? lotCount : ofQuality.length}`}
        />
      </div>

      {view === "chart" ? (
        <>
          <Panel title="Цена за штуку по дням" className="">
            <div className="px-4 pt-3.5 pb-3">
              <PriceChart
                days={chartDays}
                hovered={hovered}
                onHover={setHovered}
              />
            </div>
          </Panel>
          <Panel title="Продаж в день" className="">
            <div className="px-4 pt-3.5 pb-3">
              <SalesChart
                days={chartDays}
                hovered={hovered}
                onHover={setHovered}
              />
            </div>
          </Panel>
        </>
      ) : (
        <Panel title="По дням" className="">
          <DayTable days={chartDays} />
        </Panel>
      )}

      {characteristics}

      <Panel
        title="Лоты сейчас"
        aside={
          <PanelAsideText>
            {[
              shownLots.length < lots.length && `показано ${shownLots.length}`,
              lotCount > lots.length
                ? `${lots.length} дешёвых из ${lotCount}`
                : `${lotCount}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </PanelAsideText>
        }
        className=""
      >
        {isArtefact && lots.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-b border-solid border-line px-4 py-2.5">
            <QualityToggle
              label="Редкость лотов"
              quality={lotQuality}
              onChange={setLotQuality}
            />
            <LevelFilter levels={levels} onChange={setLevels} />
          </div>
        )}
        {shownLots.length > 0 ? (
          <AuctionLots
            lots={shownLots}
            isArtefact={isArtefact}
            now={Date.parse(renderedAt)}
          />
        ) : (
          <div className="p-8 text-center text-[13.5px] text-muted">
            {lots.length > 0
              ? "Таких лотов сейчас нет"
              : lotsAt || !isSyncing
                ? "Лотов нет"
                : "Загружаю лоты…"}
          </div>
        )}
      </Panel>
    </>
  );
}
