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
import { StatCard, StatGrid } from "@/components/StatCard";
import { FilterChip } from "@/components/ui/FilterChip";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import { TEXT_FIELD } from "@/components/ui/styles";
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

/** Null is all of them. */
function QualityFilter({
  label,
  quality,
  onChange,
}: {
  label: string;
  quality: number | null;
  onChange: (quality: number | null) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      <FilterChip isSelected={quality === null} onClick={() => onChange(null)}>
        Все
      </FilterChip>
      {QUALITIES.map((one) => (
        <FilterChip
          key={one.quality}
          icon={
            <span className="grid size-4.5 flex-none place-items-center">
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: one.color }}
              />
            </span>
          }
          isSelected={quality === one.quality}
          onClick={() => onChange(one.quality)}
        >
          {one.label}
        </FilterChip>
      ))}
    </div>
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
        className={`${TEXT_FIELD} h-8 px-1.5 font-mono`}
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
      className="flex flex-wrap items-center gap-x-3 gap-y-2 text-body-medium text-on-surface-variant"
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
      <div className="flex flex-wrap gap-2">
        {shortcuts.map(({ label, levels }) => (
          <FilterChip
            key={label}
            isSelected={levels.from === from && levels.to === to}
            onClick={() => onChange(levels)}
          >
            {label}
          </FilterChip>
        ))}
      </div>
    </div>
  );
}

function DayTable({ days }: { days: ChartDay[] }) {
  const cell = "h-10 px-4 font-mono text-body-medium whitespace-nowrap";
  const head =
    "h-12 px-4 text-left text-label-medium whitespace-nowrap text-on-surface-variant";
  return (
    <div className="max-h-120 overflow-auto">
      <table className="w-full border-collapse">
        <thead className="sticky top-0 bg-surface-container">
          <tr>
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
              className="border-b border-solid border-outline-variant/50 last:border-b-0"
            >
              <td className={`${cell} text-on-surface`}>{day.label}</td>
              {day.sales === null ? (
                <td
                  colSpan={4}
                  className={`${cell} font-sans text-on-surface-variant`}
                >
                  история ещё не собрана
                </td>
              ) : (
                <>
                  <td className={`${cell} text-on-surface`}>
                    {day.median === null ? "—" : formatPrice(day.median)}
                  </td>
                  <td className={`${cell} text-on-surface-variant`}>
                    {day.min === null ? "—" : formatPrice(day.min)}
                  </td>
                  <td className={`${cell} text-on-surface-variant`}>
                    {day.sales}
                  </td>
                  <td className={`${cell} text-on-surface-variant`}>
                    {day.amount}
                  </td>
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
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-body-medium text-on-surface-variant">
        <span className="flex items-center gap-2" role="status">
          <span
            className={`size-2 rounded-full ${
              status === "failed"
                ? "bg-error"
                : status === "pending"
                  ? "animate-pulse bg-outline-variant"
                  : "bg-success"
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

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <SegmentedButton
          label="Период"
          options={PERIODS.map((p) => ({ value: p, label: `${p} дней` }))}
          value={period}
          onChange={setPeriod}
        />
        {isArtefact && (
          <QualityFilter
            label="Редкость"
            quality={quality}
            onChange={(next) => {
              setQuality(next);
              // The lots follow, and can then be set apart.
              setLotQuality(next);
            }}
          />
        )}
        <div className="max-w-full medium:ml-auto">
          <SegmentedButton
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

      <StatGrid>
        <StatCard
          label="Средняя цена за шт."
          value={summary.average === null ? "—" : formatPrice(summary.average)}
          hint={`медианы дней за ${period} дн., по числу продаж`}
        />
        <StatCard
          label="Минимум за шт."
          value={summary.min === null ? "—" : formatPrice(summary.min)}
          hint={`за ${period} дн.`}
        />
        <StatCard
          label="Продаж"
          value={summary.sales.toLocaleString("ru-RU")}
          hint={`за ${period} дн.`}
        />
        <StatCard
          label="Дешевле всего сейчас"
          value={cheapest === null ? "—" : formatPrice(cheapest)}
          hint={`выкуп за шт., лотов ${quality === null ? lotCount : ofQuality.length}`}
        />
      </StatGrid>

      {view === "chart" ? (
        <>
          <Panel title="Цена за штуку по дням" className="">
            <div className="px-4 pb-4">
              <PriceChart
                days={chartDays}
                hovered={hovered}
                onHover={setHovered}
              />
            </div>
          </Panel>
          <Panel title="Продаж в день" className="">
            <div className="px-4 pb-4">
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

      {/* Its own fragment: the server sends the card as a deferred chunk,
          and as one of several children React would then ask it for a key. */}
      <>{characteristics}</>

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
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 pb-4">
            <QualityFilter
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
          <div className="px-4 pt-4 pb-10 text-center text-body-medium text-on-surface-variant">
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
