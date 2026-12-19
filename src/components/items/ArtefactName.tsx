"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { useItemStats } from "@/components/gear/use-item-stats";
import { bonusValue } from "@/lib/gear/artefact-bonuses";
import { gradeOfPercent, rowAtPercent } from "@/lib/gear/artefact-quality";
import { ARTEFACT_GRADES, gradeColor, itemStatsPath } from "@/lib/gear/gear";
import { PROPERTIES, totalClassName } from "@/lib/gear/properties";
import { format, signed } from "./combat-parts";
import { activeBonuses, type InsertedArtefact } from "./container-build";

const WIDTH = 320;
const GAP = 6;
/** About as tall as the longest one. */
const HEIGHT = 420;

type Position = { left: number; top?: number; bottom?: number };

/** Next to the name, above it if there is no room below. */
function positionBy(rect: DOMRect): Position {
  const left = Math.max(
    GAP,
    Math.min(rect.left, window.innerWidth - WIDTH - GAP),
  );
  const isAbove =
    window.innerHeight - rect.bottom < HEIGHT &&
    rect.top > window.innerHeight - rect.bottom;
  return isAbove
    ? { left, bottom: window.innerHeight - rect.top + GAP }
    : { left, top: rect.bottom + GAP };
}

/** An artefact's name. Pointing at it, or tapping it, shows all that this very artefact gives. */
export function ArtefactName({
  artefact,
  className = "",
}: {
  artefact: InsertedArtefact;
  className?: string;
}) {
  const id = useId();
  const [position, setPosition] = useState<Position | null>(null);
  const isOpen = position !== null;

  useEffect(() => {
    if (!isOpen) return;
    const close = () => setPosition(null);
    // It doesn't move along with the name.
    window.addEventListener("scroll", close, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", close, { capture: true });
  }, [isOpen]);

  const open = (element: HTMLElement) =>
    setPosition(positionBy(element.getBoundingClientRect()));
  return (
    <>
      <button
        type="button"
        aria-describedby={isOpen ? id : undefined}
        onMouseEnter={(event) => open(event.currentTarget)}
        onMouseLeave={() => setPosition(null)}
        onFocus={(event) => open(event.currentTarget)}
        onBlur={() => setPosition(null)}
        onKeyDown={(event) => event.key === "Escape" && setPosition(null)}
        className={`cursor-help border-0 bg-transparent p-0 text-left underline decoration-dotted underline-offset-3 ${className}`}
      >
        {artefact.item.name}
      </button>
      {position &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            style={{ ...position, width: WIDTH }}
            className="pointer-events-none fixed z-50 max-w-[calc(100vw-12px)] rounded-md border border-solid border-line bg-surface p-3 font-golos shadow-lg"
          >
            <ArtefactCard artefact={artefact} />
          </div>,
          document.body,
        )}
    </>
  );
}

function ArtefactCard({ artefact }: { artefact: InsertedArtefact }) {
  const { item, level, percent } = artefact;
  const { stats, hasFailed } = useItemStats(itemStatsPath(item, level));
  const grade = ARTEFACT_GRADES[gradeOfPercent(percent)];
  const bonuses = activeBonuses(artefact);
  const rows = stats?.sections.flatMap((section) => section.rows) ?? [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline gap-2">
        <span
          className="size-2.5 flex-none self-center rounded-full"
          style={{ backgroundColor: gradeColor(grade.id) }}
        />
        <span className="min-w-0 flex-1 text-[13.5px] leading-tight font-semibold text-ink">
          {item.name}
        </span>
        <span className="font-jetbrains-mono text-[12.5px] text-muted">
          +{level} · {format(percent, 2)}%
        </span>
      </div>
      {rows.length === 0 && (
        <div className="text-[12.5px] text-muted">
          {hasFailed
            ? "Характеристики сейчас недоступны"
            : "Загружаю характеристики…"}
        </div>
      )}
      <dl className="m-0 flex flex-col gap-0.5">
        {rows.map((row) => {
          const { label, value, tone } = row.range
            ? rowAtPercent(row, percent)
            : row;
          return (
            <Line
              key={label}
              label={label}
              value={value}
              className={
                tone === "good"
                  ? "text-tone-green-52"
                  : tone === "bad"
                    ? "text-tone-red-55"
                    : "text-ink"
              }
            />
          );
        })}
      </dl>
      {bonuses.length > 0 && (
        <div>
          <div className="mb-0.5 text-[12px] font-semibold text-ink-strong">
            Дополнительные
          </div>
          <dl className="m-0 flex flex-col gap-0.5">
            {PROPERTIES.filter((one) => bonuses.includes(one.id)).map(
              ({ id, label, unit = "", better }) => {
                const value = bonusValue(item.id, id, { level, percent });
                return (
                  <Line
                    key={id}
                    label={label}
                    value={`${signed(value)}${unit}`}
                    className={totalClassName(value, better)}
                  />
                );
              },
            )}
          </dl>
        </div>
      )}
      <div className="text-[12px] leading-[1.4] text-muted">
        Без эффективности и защиты контейнера
      </div>
    </div>
  );
}

function Line({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[12.5px] leading-[1.4]">
      <dt className="min-w-0 text-ink-soft">{label}</dt>
      <dd className={`m-0 text-right font-jetbrains-mono ${className}`}>
        {value}
      </dd>
    </div>
  );
}
