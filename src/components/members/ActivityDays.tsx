import type { DayStatus } from "@/lib/members/activity";

const LABEL_EVERY_DAYS = 7;

export const DAY_STYLES: Record<
  DayStatus,
  { className: string; title: string }
> = {
  on: { className: "bg-primary", title: "заходил" },
  off: { className: "bg-surface-container-highest", title: "не заходил" },
  before: {
    className: "border border-dashed border-outline",
    title: "ещё не в клане",
  },
  unknown: {
    className: "border border-dotted border-outline",
    title: "ещё не записывалось",
  },
};

/** A square for each day, filled if the player logged in. */
export function ActivityDays({
  days,
  statuses,
}: {
  days: string[];
  statuses: DayStatus[];
}) {
  return (
    <div
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
    >
      {days.map((day, i) => {
        const [, month, date] = day.split("-");
        const { className, title } = DAY_STYLES[statuses[i]];
        const hasLabel =
          i === 0 ||
          i === days.length - 1 ||
          Number(date) % LABEL_EVERY_DAYS === 0;
        return (
          <div
            key={day}
            title={`${date}.${month} · ${title}`}
            className="flex flex-col items-center gap-1.25"
          >
            <div
              data-day-status={statuses[i]}
              className={`aspect-square w-full rounded-xs ${className}`}
            />
            <span className="h-4 font-mono text-label-small text-on-surface-variant">
              {hasLabel ? Number(date) : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}
