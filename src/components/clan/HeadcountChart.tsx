import type { HeadcountDay } from "@/lib/members/clan-stats";
import { Panel, PanelAsideText } from "./Panel";

const COLUMN_GAP = "gap-[clamp(3px,0.6vw,8px)]";
const HEADROOM = 1.1;

function dayTitle({ label, count, joined, left }: HeadcountDay) {
  return [
    `${label} · ${count} в клане`,
    joined > 0 && `вступили ${joined}`,
    left > 0 && `ушли ${left}`,
  ]
    .filter(Boolean)
    .join(", ");
}

export function HeadcountChart({ days }: { days: HeadcountDay[] }) {
  const peak = Math.max(1, ...days.map(({ count }) => count)) * HEADROOM;
  const lastIndex = days.length - 1;

  return (
    <Panel
      title="Численность по дням"
      aside={
        <PanelAsideText>
          {`${days[0]?.label} — ${days[lastIndex]?.label}`}
        </PanelAsideText>
      }
      className="flex-[999_1_560px]"
    >
      <div className="px-4 pb-4">
        {/* On a phone it scrolls, from the last days on: that is where a right-to-left box starts. */}
        <div className="overflow-x-auto [direction:rtl]">
          <div className="min-w-120 [direction:ltr]">
            <div className={`flex h-50 items-end ${COLUMN_GAP}`}>
              {days.map((day, index) => {
                const isToday = index === lastIndex;
                return (
                  <div
                    key={day.label}
                    title={dayTitle(day)}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.25"
                  >
                    <span
                      className={`font-mono text-label-small ${isToday ? "text-on-surface" : "text-on-surface-variant"}`}
                    >
                      {day.count}
                    </span>
                    <div
                      className={`w-full rounded-t-xs ${isToday ? "bg-primary" : "bg-outline-variant"}`}
                      style={{ height: `${(day.count / peak) * 100}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div
              className={`flex border-t border-solid border-outline-variant pt-1.5 ${COLUMN_GAP}`}
            >
              {days.map((day) => (
                <div
                  key={day.label}
                  className="flex min-w-0 flex-1 flex-col items-center gap-0.5 font-mono text-label-small"
                >
                  <span
                    className={
                      day.isWeekend
                        ? "font-bold text-on-surface"
                        : "text-on-surface-variant"
                    }
                  >
                    {day.dayOfMonth}
                  </span>
                  <span className="text-success">
                    {day.joined > 0 && `+${day.joined}`}
                  </span>
                  <span className="text-error">
                    {day.left > 0 && `−${day.left}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-body-small text-on-surface-variant">
          <span>
            <span className="font-mono text-success">+n</span> вступили
          </span>
          <span>жирным — выходные</span>
          <span>
            <span className="font-mono text-error">−n</span> ушли
          </span>
        </div>
      </div>
    </Panel>
  );
}
