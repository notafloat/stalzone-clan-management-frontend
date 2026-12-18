"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { formatPrice, formatShortPrice } from "@/lib/auction/auction";

/** A day as the charts draw it. Null where nothing sold, or the history doesn't reach. */
export type ChartDay = {
  day: string;
  /** "19.12" */
  label: string;
  median: number | null;
  min: number | null;
  sales: number | null;
  amount: number | null;
};

const PRICE_HEIGHT = 230;
const SALES_HEIGHT = 150;
const MARGIN = { top: 12, right: 14, bottom: 26, left: 66 };
const MAX_BAR_WIDTH = 24;
const BAR_RADIUS = 4;
const SERIES = [
  { key: "median", label: "Медиана за штуку", color: "var(--series-1)" },
  { key: "min", label: "Минимум за штуку", color: "var(--series-2)" },
] as const;

function niceStep(rough: number) {
  const power = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / power;
  return (
    (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power
  );
}

/** Round values from below `min` to above `max`. */
function niceTicks(min: number, max: number, count = 4) {
  if (max <= min) max = min + 1;
  const step = niceStep((max - min) / count);
  const ticks: number[] = [];
  for (
    let tick = Math.floor(min / step) * step;
    tick < max + step;
    tick += step
  ) {
    ticks.push(tick);
    if (tick >= max) break;
  }
  return ticks;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Days side by side, the same in both charts, so that a day is in one column. */
function bands(width: number, count: number) {
  const inner = Math.max(0, width - MARGIN.left - MARGIN.right);
  const band = count > 0 ? inner / count : 0;
  return { band, center: (i: number) => MARGIN.left + band * (i + 0.5) };
}

/** Enough labels to read the dates by, never so many that they touch. */
function labelEvery(band: number) {
  const minGap = 44;
  return Math.max(1, Math.ceil(minGap / Math.max(band, 1)));
}

function XAxis({
  days,
  band,
  center,
  y,
}: {
  days: ChartDay[];
  band: number;
  center: (i: number) => number;
  y: number;
}) {
  const every = labelEvery(band);
  const last = days.length - 1;
  return (
    <g>
      {days.map((day, i) =>
        (last - i) % every === 0 ? (
          <text
            key={day.day}
            x={center(i)}
            y={y + 17}
            textAnchor="middle"
            className="fill-muted font-jetbrains-mono text-[10.5px]"
          >
            {day.label}
          </text>
        ) : null,
      )}
    </g>
  );
}

function YGrid({
  ticks,
  scale,
  width,
  format,
}: {
  ticks: number[];
  scale: (value: number) => number;
  width: number;
  format: (value: number) => string;
}) {
  return (
    <g>
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={MARGIN.left}
            x2={width - MARGIN.right}
            y1={scale(tick)}
            y2={scale(tick)}
            className="stroke-line"
            strokeWidth={1}
            shapeRendering="crispEdges"
          />
          <text
            x={MARGIN.left - 8}
            y={scale(tick) + 3.5}
            textAnchor="end"
            className="fill-muted font-jetbrains-mono text-[10.5px]"
          >
            {format(tick)}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Lines broken where a day has no value. */
function linePath(
  days: ChartDay[],
  value: (day: ChartDay) => number | null,
  x: (i: number) => number,
  y: (value: number) => number,
) {
  let path = "";
  let isDrawing = false;
  days.forEach((day, i) => {
    const v = value(day);
    if (v === null) {
      isDrawing = false;
      return;
    }
    path += `${isDrawing ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    isDrawing = true;
  });
  return path;
}

/** A column with its top corners rounded, standing on the baseline. */
function barPath(x: number, y: number, width: number, base: number) {
  const r = Math.min(BAR_RADIUS, width / 2, base - y);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${base}Z`;
}

function Tooltip({
  x,
  width,
  children,
}: {
  x: number;
  width: number;
  children: ReactNode;
}) {
  // On the side with more room, so that it never covers the day it describes.
  const isLeft = x > width / 2;
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-2 z-10 min-w-40 rounded-md border border-solid border-line bg-surface px-3 py-2 text-[12.5px] shadow-[0_4px_16px_rgb(0_0_0/0.12)]"
      style={isLeft ? { right: width - x + 12 } : { left: x + 12 }}
    >
      {children}
    </div>
  );
}

function TooltipRow({
  color,
  label,
  value,
}: {
  color?: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2 leading-[1.6]">
      {color && (
        <span
          className="h-0.5 w-3 flex-none rounded-full"
          style={{ backgroundColor: color }}
        />
      )}
      <span className="flex-1 text-ink-soft">{label}</span>
      <span className="font-jetbrains-mono text-ink">{value}</span>
    </div>
  );
}

/** The day under the pointer. */
function dayAt(
  event: PointerEvent<SVGRectElement>,
  band: number,
  count: number,
) {
  const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
  if (!box || band <= 0) return null;
  const i = Math.floor((event.clientX - box.left - MARGIN.left) / band);
  return Math.min(count - 1, Math.max(0, i));
}

export function PriceChart({
  days,
  hovered,
  onHover,
}: {
  days: ChartDay[];
  hovered: number | null;
  onHover: (index: number | null) => void;
}) {
  const [ref, width] = useWidth();
  const { band, center } = bands(width, days.length);
  const values = days.flatMap(({ median, min }) =>
    [median, min].filter((v): v is number => v !== null),
  );
  const hasValues = values.length > 0;
  const ticks = niceTicks(
    hasValues ? Math.min(...values) * 0.95 : 0,
    hasValues ? Math.max(...values) * 1.03 : 1,
  );
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const base = PRICE_HEIGHT - MARGIN.bottom;
  const y = (value: number) =>
    base - ((value - low) / (high - low)) * (base - MARGIN.top);
  const day = hovered !== null ? days[hovered] : null;

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-ink-soft">
        {SERIES.map(({ key, label, color }) => (
          <span key={key} className="flex items-center gap-2">
            <span
              className="h-0.5 w-4 rounded-full"
              style={{ backgroundColor: color }}
            />
            {label}
          </span>
        ))}
      </div>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={PRICE_HEIGHT}
            role="img"
            aria-label="Цена за штуку по дням: медиана и минимум"
            className="block"
          >
            <YGrid
              ticks={ticks}
              scale={y}
              width={width}
              format={formatShortPrice}
            />
            {day && (
              <line
                x1={center(hovered!)}
                x2={center(hovered!)}
                y1={MARGIN.top}
                y2={base}
                className="stroke-edge-207"
                strokeWidth={1}
              />
            )}
            {SERIES.map(({ key, color }) => (
              <path
                key={key}
                d={linePath(days, (d) => d[key], center, y)}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {/* A day with no neighbours would be no line at all. */}
            {SERIES.map(({ key, color }) =>
              days.map((d, i) => {
                const v = d[key];
                const isAlone =
                  v !== null &&
                  (days[i - 1]?.[key] ?? null) === null &&
                  (days[i + 1]?.[key] ?? null) === null;
                const isHovered = i === hovered && v !== null;
                return isAlone || isHovered ? (
                  <circle
                    key={`${key}-${d.day}`}
                    cx={center(i)}
                    cy={y(v!)}
                    r={4}
                    fill={color}
                    className="stroke-surface"
                    strokeWidth={2}
                  />
                ) : null;
              }),
            )}
            <XAxis days={days} band={band} center={center} y={base} />
            <rect
              x={MARGIN.left}
              y={0}
              width={Math.max(0, width - MARGIN.left - MARGIN.right)}
              height={PRICE_HEIGHT}
              fill="transparent"
              onPointerMove={(event) =>
                onHover(dayAt(event, band, days.length))
              }
              onPointerLeave={() => onHover(null)}
            />
          </svg>
        )}
        {!hasValues && width > 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-[13px] text-muted">
            За эти дни продаж нет
          </div>
        )}
        {day && (
          <Tooltip x={center(hovered!)} width={width}>
            <div className="mb-1 font-semibold text-ink">{day.label}</div>
            {day.sales === null ? (
              <div className="text-muted">История ещё не собрана</div>
            ) : day.median === null ? (
              <div className="text-muted">Продаж не было</div>
            ) : (
              <>
                {SERIES.map(({ key, label, color }) => (
                  <TooltipRow
                    key={key}
                    color={color}
                    label={label}
                    value={formatPrice(day[key]!)}
                  />
                ))}
                <TooltipRow label="Продаж" value={`${day.sales}`} />
              </>
            )}
          </Tooltip>
        )}
      </div>
    </div>
  );
}

export function SalesChart({
  days,
  hovered,
  onHover,
}: {
  days: ChartDay[];
  hovered: number | null;
  onHover: (index: number | null) => void;
}) {
  const [ref, width] = useWidth();
  const { band, center } = bands(width, days.length);
  const peak = Math.max(0, ...days.map(({ sales }) => sales ?? 0));
  const ticks = niceTicks(0, Math.max(peak, 4), 3);
  const high = ticks[ticks.length - 1];
  const base = SALES_HEIGHT - MARGIN.bottom;
  const y = (value: number) => base - (value / high) * (base - MARGIN.top);
  const barWidth = Math.max(1, Math.min(MAX_BAR_WIDTH, band - 2));
  const day = hovered !== null ? days[hovered] : null;

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg
          width={width}
          height={SALES_HEIGHT}
          role="img"
          aria-label="Число продаж по дням"
          className="block"
        >
          <YGrid
            ticks={ticks}
            scale={y}
            width={width}
            format={(v) => v.toLocaleString("ru-RU")}
          />
          {days.map((d, i) =>
            d.sales ? (
              <path
                key={d.day}
                d={barPath(
                  center(i) - barWidth / 2,
                  y(d.sales),
                  barWidth,
                  base,
                )}
                className={
                  hovered === null || hovered === i
                    ? "fill-series-1"
                    : "fill-series-1 opacity-45"
                }
              />
            ) : null,
          )}
          <line
            x1={MARGIN.left}
            x2={width - MARGIN.right}
            y1={base}
            y2={base}
            className="stroke-edge-207"
            shapeRendering="crispEdges"
          />
          <XAxis days={days} band={band} center={center} y={base} />
          {/* Each day's whole column answers, not only its bar. */}
          {days.map((d, i) => (
            <rect
              key={d.day}
              x={MARGIN.left + band * i}
              y={0}
              width={band}
              height={SALES_HEIGHT}
              fill="transparent"
              onPointerEnter={() => onHover(i)}
              onPointerLeave={() => onHover(null)}
            />
          ))}
        </svg>
      )}
      {day && (
        <Tooltip x={center(hovered!)} width={width}>
          <div className="mb-1 font-semibold text-ink">{day.label}</div>
          {day.sales === null ? (
            <div className="text-muted">История ещё не собрана</div>
          ) : (
            <>
              <TooltipRow label="Продаж" value={`${day.sales}`} />
              <TooltipRow label="Продано штук" value={`${day.amount ?? 0}`} />
            </>
          )}
        </Tooltip>
      )}
    </div>
  );
}
