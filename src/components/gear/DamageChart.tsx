"use client";

import { useState, type PointerEvent } from "react";
import {
  niceTicks,
  Tooltip,
  TooltipRow,
  useWidth,
  YGrid,
} from "@/components/charts/parts";
import { damageAt, type DamageCurve } from "@/lib/gear/damage";

const HEIGHT = 230;
const MARGIN = { top: 22, right: 20, bottom: 26, left: 40 };
/** In a fixed order, checked for colour blindness in all pairs, as the lines cross. */
const COLORS = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
];

const format = (value: number) =>
  value.toLocaleString("ru-RU", { maximumFractionDigits: 1 });

type Weapon = {
  id: string;
  /** Needed only if there are several. */
  name?: string;
  curve: DamageCurve;
  /** Which colour it has. */
  slot?: number;
};

/** Damage by distance: full up to the effective one, then falling, and none beyond the maximum. */
export function DamageChart({ weapons }: { weapons: Weapon[] }) {
  const [ref, width] = useWidth();
  const [hovered, setHovered] = useState<number | null>(null);

  const colorOf = ({ slot = 0 }: Weapon) => COLORS[slot] ?? COLORS[0];
  const base = HEIGHT - MARGIN.bottom;
  const farthest = Math.max(...weapons.map(({ curve }) => curve.max));
  const inner = Math.max(1, width - MARGIN.left - MARGIN.right);
  const xTicks = niceTicks(0, farthest, width < 480 ? 4 : 8);
  const yTicks = niceTicks(
    0,
    Math.max(...weapons.map(({ curve }) => curve.damage)),
  );
  const [xMax, yMax] = [xTicks.at(-1)!, yTicks.at(-1)!];
  const x = (distance: number) => MARGIN.left + (distance / xMax) * inner;
  const y = (damage: number) => base - (damage / yMax) * (base - MARGIN.top);

  function handleMove(event: PointerEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const distance = Math.round(((event.clientX - box.left) / inner) * xMax);
    setHovered(Math.min(farthest, Math.max(0, distance)));
  }

  return (
    <div className="flex flex-col gap-3">
      <div ref={ref} className="relative">
        {width > 0 ? (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label="Урон в зависимости от дистанции. Те же числа — в подписи под графиком."
            className="block"
          >
            <YGrid
              ticks={yTicks}
              scale={y}
              width={width}
              format={format}
              margin={MARGIN}
            />
            <text
              x={MARGIN.left - 8}
              y={10}
              textAnchor="end"
              className="fill-on-surface-variant text-label-small"
            >
              урон
            </text>
            {xTicks.map((tick) => (
              <text
                key={tick}
                x={x(tick)}
                y={base + 17}
                textAnchor="middle"
                className="fill-on-surface-variant font-mono text-label-small"
              >
                {format(tick)}
                {tick === xMax && " м"}
              </text>
            ))}
            {hovered !== null && (
              <line
                x1={x(hovered)}
                x2={x(hovered)}
                y1={MARGIN.top}
                y2={base}
                className="stroke-outline-variant"
                strokeWidth={1}
              />
            )}
            {weapons.map((weapon) => {
              const { damage, minDamage, effective, fallsUntil, max } =
                weapon.curve;
              const end = damageAt(weapon.curve, max)!;
              const color = colorOf(weapon);
              return (
                <g key={weapon.id}>
                  <path
                    d={`M${x(0)},${y(damage)}L${x(effective)},${y(damage)}${
                      fallsUntil < max
                        ? `L${x(fallsUntil)},${y(minDamage)}`
                        : ""
                    }L${x(max)},${y(end)}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {/* Where the effective distance ends: a dot. The maximum: a stop across the line. */}
                  {effective < max && (
                    <circle
                      cx={x(effective)}
                      cy={y(damage)}
                      r={4.5}
                      fill={color}
                      className="stroke-surface-container-low"
                      strokeWidth={2}
                    />
                  )}
                  {/* Where it stops falling: a hollow dot. */}
                  {fallsUntil < max && (
                    <circle
                      cx={x(fallsUntil)}
                      cy={y(minDamage)}
                      r={4}
                      stroke={color}
                      className="fill-surface-container-low"
                      strokeWidth={2}
                    />
                  )}
                  <line
                    x1={x(max)}
                    x2={x(max)}
                    y1={y(end) - 6}
                    y2={y(end) + 6}
                    stroke={color}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
            <rect
              x={MARGIN.left}
              y={0}
              width={inner}
              height={HEIGHT}
              fill="transparent"
              className="touch-pan-y"
              onPointerDown={handleMove}
              onPointerMove={handleMove}
              onPointerLeave={() => setHovered(null)}
            />
          </svg>
        ) : (
          <div style={{ height: HEIGHT }} />
        )}
        {hovered !== null && (
          <Tooltip x={x(hovered)} width={width}>
            <div className="mb-1 font-mono text-label-large text-on-surface">
              {hovered} м
            </div>
            {weapons
              .map((weapon) => ({
                weapon,
                damage: damageAt(weapon.curve, hovered),
              }))
              // The most first, and those that don't reach last.
              .sort((a, b) => (b.damage ?? -1) - (a.damage ?? -1))
              .map(({ weapon, damage }) => (
                <TooltipRow
                  key={weapon.id}
                  color={colorOf(weapon)}
                  label={weapon.name ?? "Урон"}
                  value={damage === null ? "не достаёт" : format(damage)}
                />
              ))}
          </Tooltip>
        )}
      </div>
      <ul className="flex flex-col gap-1.5 text-body-medium">
        {weapons.map((weapon) => (
          <li key={weapon.id} className="flex items-baseline gap-2">
            <span
              aria-hidden
              className="h-0.5 w-4 flex-none -translate-y-1 rounded-full"
              style={{ backgroundColor: colorOf(weapon) }}
            />
            <span className="text-on-surface-variant">
              {weapon.name && (
                <span className="font-medium text-on-surface">
                  {weapon.name}:{" "}
                </span>
              )}
              <Summary curve={weapon.curve} />
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 text-body-small text-on-surface-variant">
        Закрашенная точка — конец эффективной дистанции, до неё урон полный.
        Полая — дальше урон уже не падает. Черта на конце линии — максимальная
        дистанция. Что между точками урон падает равномерно — предположение.
      </p>
    </div>
  );
}

function Summary({
  curve: { damage, minDamage, effective, fallsUntil, max, isFallKnown },
}: {
  curve: DamageCurve;
}) {
  if (effective === max) {
    return (
      <>
        урон {format(damage)}
        {isFallKnown && " без падения"} до {format(max)} м
        {!isFallKnown && ", падает ли он — в базе не указано"}
      </>
    );
  }
  return (
    <>
      эффективная {format(effective)} м (урон {format(damage)}), к{" "}
      {format(fallsUntil)} м падает до {format(minDamage)}, максимальная{" "}
      {format(max)} м
    </>
  );
}
