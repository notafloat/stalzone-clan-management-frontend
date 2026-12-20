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
  good: "text-success",
  bad: "text-error",
  upgrade: "text-warning",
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
      <div role="status" className="text-body-medium text-on-surface-variant">
        {hasFailed
          ? "Характеристики из базы игры сейчас недоступны"
          : "Загружаю характеристики…"}
      </div>
    );
  }
  return (
    <>
      {stats.sections.length === 0 && (
        <div className="text-body-medium text-on-surface-variant">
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
          <summary className="w-fit cursor-pointer text-label-large text-primary">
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
        <p className="m-0 max-w-[75ch] text-body-medium whitespace-pre-line text-on-surface-variant">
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
    <div className="col-span-full py-0.75 text-on-surface-variant">{label}</div>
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
      {title && <h3 className="m-0 mb-1 text-label-large">{title}</h3>}
      {children}
    </section>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-8 text-body-medium medium:grid-cols-2">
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
      className="flex items-baseline gap-3 border-b border-solid border-outline-variant/50 py-0.75"
    >
      <span className="min-w-0 flex-1 text-on-surface-variant">{label}</span>
      <span
        className={`flex-none ${/\d/.test(value) ? "font-mono text-body-small" : ""} ${className}`}
      >
        {value}
      </span>
    </div>
  );
}
