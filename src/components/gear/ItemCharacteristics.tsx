"use client";

import type { ReactNode } from "react";
import type {
  ItemStats,
  StatRow,
  StatSection,
  StatTone,
} from "@/lib/gear/item-stats";
import { useItemStats } from "./use-item-stats";

/** Full class strings, so Tailwind can detect them. */
const TONE_CLASSES: Record<StatTone, string> = {
  good: "text-tone-green-52",
  bad: "text-tone-red-55",
  upgrade: "text-tone-amber-52",
};

/** From the game's item database, so the same for everyone who has the item at that level. */
export function ItemCharacteristics({
  path,
  mainTitle = "Характеристики",
  showDescription = false,
  changeRow = (row) => row,
  renderExtra,
}: {
  path: string;
  /** Of the first section, unless the game gives it one. Empty where the page says it already. */
  mainTitle?: string;
  showDescription?: boolean;
  /** Shows a row otherwise than the database has it. */
  changeRow?: (row: StatRow) => StatRow;
  /** Goes last. */
  renderExtra?: (stats: ItemStats) => ReactNode;
}) {
  const { stats, hasFailed } = useItemStats(path);
  if (!stats) {
    return (
      <div role="status" className="text-[13px] text-muted">
        {hasFailed
          ? "Характеристики из базы игры сейчас недоступны"
          : "Загружаю характеристики…"}
      </div>
    );
  }
  return (
    <>
      {stats.sections.length === 0 && (
        <div className="text-[13px] text-muted">
          У этого предмета нет характеристик
        </div>
      )}
      {stats.sections.map((section, index) => (
        <StatRows
          key={index}
          section={{ ...section, rows: section.rows.map(changeRow) }}
          fallbackTitle={index === 0 ? mainTitle : "Прочее"}
        />
      ))}
      {stats.details.length > 0 && (
        <details>
          <summary className="w-fit cursor-pointer text-[13px] text-muted hover:text-ink">
            Показать все свойства
          </summary>
          <div className="flex flex-col gap-3 pt-3">
            {stats.details.map((section, index) => (
              <StatRows key={index} section={section} fallbackTitle="Прочее" />
            ))}
          </div>
        </details>
      )}
      {showDescription && stats.description && (
        <p className="m-0 max-w-[75ch] text-[14px] leading-[1.55] whitespace-pre-line text-ink-soft">
          {stats.description}
        </p>
      )}
      {renderExtra?.(stats)}
    </>
  );
}

function StatRows({
  section: { title, rows },
  fallbackTitle,
}: {
  section: StatSection;
  fallbackTitle: string;
}) {
  return (
    <Section title={title || fallbackTitle}>
      <Rows>
        {rows.map((row, index) => (
          <StatLine key={index} row={row} />
        ))}
      </Rows>
    </Section>
  );
}

function StatLine({ row: { label, value, tone } }: { row: StatRow }) {
  return value ? (
    <ValueRow
      label={label}
      value={value}
      className={tone ? TONE_CLASSES[tone] : ""}
    />
  ) : (
    <div className="col-span-full py-0.75 text-ink-soft">{label}</div>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section data-gear-section={title}>
      {title && <h3 className="m-0 mb-1 text-[13px] font-semibold">{title}</h3>}
      {children}
    </section>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-8 text-[13px] min-[560px]:grid-cols-2">
      {children}
    </div>
  );
}

export function ValueRow({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className: string;
}) {
  return (
    <div
      data-stat={label}
      className="flex items-baseline gap-3 border-b border-solid border-line-soft py-0.75"
    >
      <span className="min-w-0 flex-1 text-ink-soft">{label}</span>
      <span
        className={`flex-none font-jetbrains-mono text-[12.5px] ${className}`}
      >
        {value}
      </span>
    </div>
  );
}
