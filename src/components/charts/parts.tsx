"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Around a chart's plot, for its axes. */
export const MARGIN = { top: 12, right: 14, bottom: 26, left: 66 };

function niceStep(rough: number) {
  const power = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / power;
  return (
    (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power
  );
}

/** Round values from below `min` to above `max`. */
export function niceTicks(min: number, max: number, count = 4) {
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

export function useWidth() {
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

export function YGrid({
  ticks,
  scale,
  width,
  format,
  margin = MARGIN,
}: {
  ticks: number[];
  scale: (value: number) => number;
  width: number;
  format: (value: number) => string;
  margin?: { left: number; right: number };
}) {
  return (
    <g>
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={margin.left}
            x2={width - margin.right}
            y1={scale(tick)}
            y2={scale(tick)}
            className="stroke-line"
            strokeWidth={1}
            shapeRendering="crispEdges"
          />
          <text
            x={margin.left - 8}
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

export function Tooltip({
  x,
  width,
  children,
}: {
  x: number;
  width: number;
  children: ReactNode;
}) {
  // On the side with more room, so that it never covers what it describes.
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

export function TooltipRow({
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
