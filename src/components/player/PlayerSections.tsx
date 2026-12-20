import { Panel, PanelAsideText } from "@/components/clan/Panel";
import { LocalTime } from "@/components/LocalTime";
import { ActivityDays, DAY_STYLES } from "@/components/members/ActivityDays";
import { dayKey } from "@/lib/dates";
import type { EventType } from "@/lib/db/schema";
import { countActive, dayStatuses, lastDays } from "@/lib/members/activity";
import { pluralRu } from "@/lib/plural";
import { displayValue, EVENT_STYLES } from "@/lib/tracker/events";

const GRID_DAYS = 18;

export function ActivityGrid({
  activeDays,
  joinedAt,
  trackingStart,
  now,
}: {
  activeDays: Set<string>;
  joinedAt: Date;
  trackingStart: Date | null;
  now: Date;
}) {
  const days = lastDays(dayKey(now), GRID_DAYS);
  const statuses = dayStatuses(days, { activeDays, joinedAt, trackingStart });
  const { active, known } = countActive(statuses);

  return (
    <Panel
      title="Активность"
      aside={
        <PanelAsideText>
          заходил {active} из {known} {pluralRu(known, ["дня", "дней", "дней"])}
        </PanelAsideText>
      }
      className=""
    >
      <div className="px-4 pb-4">
        <ActivityDays days={days} statuses={statuses} />
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-body-small text-on-surface-variant">
          {Object.values(DAY_STYLES).map(({ className, title }) => (
            <span key={title} className="inline-flex items-center gap-1.5">
              <span className={`size-2.5 rounded-xs ${className}`} />
              {title}
            </span>
          ))}
        </div>
      </div>
    </Panel>
  );
}

export type HistoryEvent = {
  id: number;
  type: EventType;
  fromValue: string | null;
  toValue: string | null;
  occurredAt: Date;
};

export function RankHistory({
  events,
  title = "История званий",
}: {
  events: HistoryEvent[];
  title?: string;
}) {
  return (
    <Panel
      title={title}
      aside={<PanelAsideText>{events.length}</PanelAsideText>}
      className=""
    >
      <div className="px-4 pb-3">
        {events.map((event) => {
          const style = EVENT_STYLES[event.type];
          return (
            <div
              key={event.id}
              className="grid grid-cols-[14px_minmax(0,1fr)] gap-3 py-2.5"
            >
              <span
                className="mt-1.25 size-2.25 rounded-full"
                style={{ backgroundColor: style.color }}
              />
              <div>
                <div className="text-body-medium">
                  <span className="font-medium" style={{ color: style.color }}>
                    {style.label}
                  </span>{" "}
                  <span className="text-on-surface-variant">
                    {[event.fromValue, event.toValue]
                      .filter((value) => value !== null)
                      .map((value) => displayValue(event.type, value).text)
                      .join(" → ")}
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-body-small text-on-surface-variant">
                  <LocalTime value={event.occurredAt} format="dateTime" />
                </div>
              </div>
            </div>
          );
        })}
        {events.length === 0 && (
          <div className="py-2.5 text-body-medium text-on-surface-variant">
            Записей пока нет
          </div>
        )}
      </div>
    </Panel>
  );
}
