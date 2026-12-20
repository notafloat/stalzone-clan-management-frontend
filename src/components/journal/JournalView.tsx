"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { saveEventNote } from "@/app/journal/actions";
import { LocalTime, useTimeZone } from "@/components/LocalTime";
import { NoteField } from "@/components/NoteField";
import { FilterChip } from "@/components/ui/FilterChip";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchField } from "@/components/ui/SearchField";
import { CHIP_ROW } from "@/components/ui/styles";
import { dayKey, formatDayHeading } from "@/lib/dates";
import type { EventType } from "@/lib/db/schema";
import { playerPath } from "@/lib/members/members";
import { pluralRu } from "@/lib/plural";
import { displayValue, EVENT_STYLES } from "@/lib/tracker/events";
import type { JournalEvent } from "@/lib/tracker/journal";

const EVENT_TYPES = Object.keys(EVENT_STYLES) as EventType[];

const EVENT_FORMS: [string, string, string] = ["событие", "события", "событий"];
const formatEventCount = (count: number) =>
  `${count} ${pluralRu(count, EVENT_FORMS)}`;

const COLUMNS_WITH_NOTES =
  "grid-cols-[88px_128px_minmax(170px,1.2fr)_136px_136px_minmax(180px,1.6fr)]";
const COLUMNS_WITHOUT_NOTES =
  "grid-cols-[88px_128px_minmax(170px,1.2fr)_136px_136px]";
const HEADER_CELL =
  "flex h-10 items-center px-3 text-label-medium text-on-surface-variant first:pl-4";

type DayGroup = { key: string; heading: string; events: JournalEvent[] };

function groupByDay(events: JournalEvent[], timeZone: string): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const event of events) {
    const key = dayKey(event.occurredAt, timeZone);
    const last = groups[groups.length - 1];
    if (last?.key === key) {
      last.events.push(event);
    } else {
      groups.push({
        key,
        heading: formatDayHeading(event.occurredAt, timeZone),
        events: [event],
      });
    }
  }
  return groups;
}

export function JournalView({
  events,
  canEditNotes,
}: {
  events: JournalEvent[];
  canEditNotes: boolean;
}) {
  const timeZone = useTimeZone();
  const [type, setType] = useState<EventType | "all">("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const byType = new Map<EventType, number>();
    for (const event of events) {
      byType.set(event.type, (byType.get(event.type) ?? 0) + 1);
    }
    return byType;
  }, [events]);

  const groups = useMemo(() => {
    const search = query.trim().toLowerCase();
    const visible = events.filter(
      (event) =>
        (type === "all" || event.type === type) &&
        (!search ||
          event.name.toLowerCase().includes(search) ||
          event.currentName.toLowerCase().includes(search)),
    );
    return groupByDay(visible, timeZone);
  }, [events, type, query, timeZone]);

  const oldest = events[events.length - 1]?.occurredAt;
  const columns = canEditNotes ? COLUMNS_WITH_NOTES : COLUMNS_WITHOUT_NOTES;
  const emptyText =
    events.length === 0
      ? "Событий пока нет. Они появятся, когда начнётся запись."
      : "Событий не найдено";

  return (
    <>
      <PageHeader
        title="События клана"
        supporting={
          <>
            {formatEventCount(events.length)}
            {oldest && (
              <>
                {" "}
                с{" "}
                <span className="font-mono">
                  <LocalTime value={oldest} format="date" />
                </span>
              </>
            )}{" "}
            · проверка каждые 5 мин
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <div role="group" aria-label="Событие" className={CHIP_ROW}>
          <FilterChip
            count={events.length}
            isSelected={type === "all"}
            onClick={() => setType("all")}
          >
            Все
          </FilterChip>
          {EVENT_TYPES.map((id) => (
            <FilterChip
              key={id}
              icon={
                <span
                  className="m-1.25 size-2 rounded-full"
                  style={{ backgroundColor: EVENT_STYLES[id].color }}
                />
              }
              count={counts.get(id) ?? 0}
              isSelected={type === id}
              onClick={() => setType(id)}
            >
              {EVENT_STYLES[id].label}
            </FilterChip>
          ))}
        </div>
        <SearchField
          label="Поиск по нику"
          value={query}
          onChange={setQuery}
          className="medium:max-w-70 large:ml-auto"
        />
      </div>

      <div className="hidden overflow-x-auto rounded-md bg-surface-container-low expanded:block">
        <div className="min-w-210">
          <div
            className={`grid border-b border-solid border-outline-variant bg-surface-container ${columns}`}
          >
            <div className={HEADER_CELL}>Время</div>
            <div className={HEADER_CELL}>Событие</div>
            <div className={HEADER_CELL}>Ник</div>
            <div className={HEADER_CELL}>Было</div>
            <div className={HEADER_CELL}>Стало</div>
            {canEditNotes && <div className={HEADER_CELL}>Заметка</div>}
          </div>
          {groups.map((group) => (
            <div key={group.key}>
              <DayHeading heading={group.heading} count={group.events.length} />
              {group.events.map((event) => (
                <EventRow
                  key={event.id}
                  event={event}
                  columns={columns}
                  canEditNotes={canEditNotes}
                />
              ))}
            </div>
          ))}
          {groups.length === 0 && (
            <div className="p-10 text-center text-body-medium text-on-surface-variant">
              {emptyText}
            </div>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-md bg-surface-container-low expanded:hidden">
        {groups.map((group) => (
          <div key={group.key}>
            <DayHeading heading={group.heading} count={group.events.length} />
            {group.events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        ))}
        {groups.length === 0 && (
          <div className="p-8 text-center text-body-medium text-on-surface-variant">
            {emptyText}
          </div>
        )}
      </div>
    </>
  );
}

function DayHeading({ heading, count }: { heading: string; count: number }) {
  return (
    <div className="flex h-9 items-center justify-between gap-3 bg-surface-container px-4">
      <span className="text-label-large">{heading}</span>
      <span className="text-body-small text-on-surface-variant">
        {formatEventCount(count)}
      </span>
    </div>
  );
}

function PlayerName({ event }: { event: JournalEvent }) {
  if (!event.inClan) {
    return (
      <>
        <span className="font-medium text-on-surface-variant">
          {event.name}
        </span>{" "}
        <span className="text-body-small text-on-surface-variant">
          не в клане
        </span>
      </>
    );
  }
  return (
    <Link
      href={playerPath(event.currentName)}
      className="font-medium text-on-surface no-underline hover:underline"
    >
      {event.name}
    </Link>
  );
}

function EventRow({
  event,
  columns,
  canEditNotes,
}: {
  event: JournalEvent;
  columns: string;
  canEditNotes: boolean;
}) {
  const style = EVENT_STYLES[event.type];
  const from = displayValue(event.type, event.fromValue);
  const to = displayValue(event.type, event.toValue);

  return (
    <div
      className={`grid min-h-10 items-center border-t border-solid border-outline-variant/50 text-body-medium ${columns}`}
    >
      <div className="px-4 font-mono text-body-small text-on-surface-variant">
        <LocalTime value={event.occurredAt} format="time" />
      </div>
      <div className="px-3 font-medium" style={{ color: style.color }}>
        {style.label}
      </div>
      <div className="min-w-0 truncate px-3">
        <PlayerName event={event} />
      </div>
      <div className="truncate px-3" style={{ color: from.color }}>
        {from.text}
      </div>
      <div className="truncate px-3" style={{ color: to.color }}>
        {to.text}
      </div>
      {canEditNotes && (
        <div className="min-w-0 px-2">
          <NoteField
            initialValue={event.note ?? ""}
            label={`Заметка к событию: ${event.name}`}
            updatedBy={event.noteUpdatedBy}
            onSave={(value) => saveEventNote(event.id, value)}
          />
        </div>
      )}
    </div>
  );
}

function EventCard({ event }: { event: JournalEvent }) {
  const style = EVENT_STYLES[event.type];
  const from = displayValue(event.type, event.fromValue);
  const to = displayValue(event.type, event.toValue);

  return (
    <div className="grid grid-cols-[44px_minmax(0,1fr)] gap-2.5 border-t border-solid border-outline-variant/50 px-3.5 py-2.75">
      <span className="pt-0.5 font-mono text-body-small text-on-surface-variant">
        <LocalTime value={event.occurredAt} format="time" />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-2 text-body-large wrap-anywhere">
          <span className="font-medium" style={{ color: style.color }}>
            {style.label}
          </span>
          <span>
            <PlayerName event={event} />
          </span>
        </div>
        <div className="mt-0.75 text-body-medium text-on-surface-variant">
          {from.text} → {to.text}
        </div>
        {event.note && (
          <div className="mt-1 text-body-medium text-on-surface-variant">
            {event.note}
          </div>
        )}
      </div>
    </div>
  );
}
