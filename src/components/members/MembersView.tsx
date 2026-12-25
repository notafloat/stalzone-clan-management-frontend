"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Icon } from "@/components/ui/Icon";
import { FILTER_LIST_OFF } from "@/components/ui/icons";
import { Snackbar } from "@/components/ui/Snackbar";
import { button } from "@/components/ui/styles";
import { ABSENCE_STYLES, needsAttention } from "@/lib/members/members";
import {
  sortRows,
  type RosterMember,
  type RosterRow,
  type SortState,
} from "@/lib/members/roster-sort";
import { knownTags } from "@/lib/members/tags";
import { pluralRu } from "@/lib/plural";
import type { AbsenceRules } from "@/lib/settings/settings";
import { useMediaQuery } from "@/lib/use-media-query";
import { MembersFilter, NO_FILTER, type RosterFilter } from "./MembersFilter";
import { MembersTable, rowId } from "./MembersTable";
import { rosterFromAddress, writeRosterAddress } from "./roster-address";
import { PlayerSheet } from "./PlayerSheet";
import { PresenceIcon, type Presence } from "./roster-parts";
import { TagDialog } from "./TagDialog";
import { useOpenPlayer } from "./use-open-player";

const MESSAGE_MS = 4000;

function filterRows(
  members: RosterMember[],
  { rank, attentionOnly, query }: RosterFilter,
  rules: AbsenceRules,
) {
  const search = query.trim().toLowerCase();
  return members
    .map((member, i): RosterRow => ({ ...member, pos: i + 1 }))
    .filter(
      (row) =>
        (rank === null || row.rank === rank) &&
        (!attentionOnly || needsAttention(row, rules)) &&
        [row.name, ...row.tags].some((text) =>
          text.toLowerCase().includes(search),
        ),
    );
}

export function MembersView({
  members,
  days,
  me,
  now,
  canEditTags,
  canEditNotes,
  canEditRules,
  rules,
}: {
  members: RosterMember[];
  /** The days of each member's `activity`. */
  days: string[];
  me: string;
  /** When the page was made, so that the server and the browser agree. */
  now: number;
  canEditTags: boolean;
  /** Also to see them. */
  canEditNotes: boolean;
  /** When a member counts as absent. */
  canEditRules: boolean;
  rules: AbsenceRules;
}) {
  const searchParams = useSearchParams();
  const [initial] = useState(() => rosterFromAddress(searchParams));
  const [filter, setFilter] = useState(initial.filter);
  const [sort, setSort] = useState(initial.sort);
  const [taggedName, setTaggedName] = useState<string | null>(null);
  const [noteName, setNoteName] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // From the `large` window class on there is room for the sheet beside the table.
  const isDocked = useMediaQuery("(width >= 1200px)", true);
  const opened = useOpenPlayer(!isDocked);
  const sheetRef = useRef<HTMLElement>(null);
  const takesFocus = useRef(false);

  const rows = useMemo(
    () => sortRows(filterRows(members, filter, rules), sort),
    [members, filter, rules, sort],
  );
  const player = members.find(({ name }) => name === opened.name);
  const index = rows.findIndex(({ name }) => name === opened.name);
  const tagged = members.find(({ name }) => name === taggedName);

  useEffect(() => {
    if (takesFocus.current) sheetRef.current?.focus();
    takesFocus.current = false;
  }, [opened.name]);

  useEffect(() => {
    if (message === null) return;
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  function changeFilter(next: RosterFilter) {
    setFilter(next);
    writeRosterAddress(next, sort);
  }

  function changeSort(next: SortState) {
    setSort(next);
    writeRosterAddress(filter, next);
  }

  function open(name: string, isByKey = false) {
    takesFocus.current = isByKey;
    setNoteName(null);
    opened.open(name);
  }

  /** The player before or after the one in the sheet. Their row is kept in sight. */
  function openNeighbour(name: string) {
    open(name);
    document.getElementById(rowId(name))?.scrollIntoView({ block: "nearest" });
  }

  function close() {
    const hadFocus = sheetRef.current?.contains(document.activeElement);
    opened.close();
    // A modal sheet gives the focus back by itself.
    if (hadFocus && player) {
      document.getElementById(rowId(player.name))?.querySelector("a")?.focus();
    }
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !isDocked || !player) return;
    // Those use the key for themselves.
    const target = event.target as Element;
    if (!target.closest("dialog, [popover], input, textarea, select")) close();
  }

  function copyName(name: string) {
    navigator.clipboard.writeText(name).then(
      () => setMessage(`Ник ${name} скопирован`),
      () => setMessage("Не удалось скопировать ник"),
    );
  }

  return (
    <>
      <MembersFilter
        members={members}
        rules={rules}
        filter={filter}
        onChange={changeFilter}
      />
      <div onKeyDown={closeOnEscape} className="flex items-start gap-4">
        <MembersTable
          rows={rows}
          openName={player?.name ?? null}
          sort={sort}
          onSortChange={changeSort}
          me={me}
          rules={rules}
          now={now}
          canEditTags={canEditTags}
          canEditNotes={canEditNotes}
          onOpen={open}
          onEditTags={setTaggedName}
          onEditNote={(name) => {
            open(name);
            setNoteName(name);
          }}
          onCopyName={copyName}
        >
          <div className="flex flex-col items-center gap-4 px-4 py-12 text-center text-body-medium text-on-surface-variant">
            {members.length === 0 ? (
              "В клане пока никого нет"
            ) : (
              <>
                Никого не нашли
                <button
                  type="button"
                  onClick={() => changeFilter(NO_FILTER)}
                  className={button("tonal")}
                >
                  <Icon path={FILTER_LIST_OFF} size={18} />
                  Сбросить фильтры
                </button>
              </>
            )}
          </div>
        </MembersTable>
        {player && (
          <PlayerSheet
            isDocked={isDocked}
            ref={sheetRef}
            position={index === -1 ? "" : `${index + 1} из ${rows.length}`}
            previous={rows[index - 1]?.name}
            next={index === -1 ? undefined : rows[index + 1]?.name}
            onOpen={openNeighbour}
            onClose={close}
            player={player}
            days={days}
            rules={rules}
            now={now}
            canEditTags={canEditTags}
            canEditNotes={canEditNotes}
            startsWithNote={noteName === player.name}
            onEditTags={() => setTaggedName(player.name)}
          />
        )}
      </div>
      <Legend rules={rules} canEditRules={canEditRules} />
      {tagged && (
        <TagDialog
          name={tagged.name}
          tags={tagged.tags}
          known={knownTags(members)}
          onClose={() => setTaggedName(null)}
        />
      )}
      {message && <Snackbar>{message}</Snackbar>}
    </>
  );
}

function Legend({
  rules,
  canEditRules,
}: {
  rules: AbsenceRules;
  canEditRules: boolean;
}) {
  const daysFrom = (days: number) =>
    `от ${days} ${pluralRu(days, ["дня", "дней", "дней"])}`;
  const signs: { presence: Presence; text: string }[] = [
    { presence: "recent", text: "заходил за последние сутки" },
    { presence: "away", text: "заходил раньше" },
    {
      presence: "warn",
      text: `${ABSENCE_STYLES.warn.label}: не заходил ${daysFrom(rules.warn)}`,
    },
    {
      presence: "crit",
      text: `${ABSENCE_STYLES.crit.label}: ${daysFrom(rules.crit)}`,
    },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-body-small text-on-surface-variant">
      {signs.map(({ presence, text }) => (
        <span key={presence} className="inline-flex items-center gap-1.5">
          <PresenceIcon presence={presence} />
          {text}
        </span>
      ))}
      {canEditRules && (
        <Link
          href="/admin?tab=inactivity"
          className="text-label-large text-primary no-underline hover:underline"
        >
          Изменить правила
        </Link>
      )}
    </div>
  );
}
