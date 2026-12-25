"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { saveMemberNote } from "@/app/members/actions";
import { LocalTime } from "@/components/LocalTime";
import { NoteField } from "@/components/NoteField";
import { Icon } from "@/components/ui/Icon";
import {
  BACKPACK,
  CONTENT_COPY,
  EDIT_NOTE,
  LABEL,
  MORE_VERT,
  PERSON,
} from "@/components/ui/icons";
import { Menu, MenuItem } from "@/components/ui/Menu";
import { SortArrow } from "@/components/ui/SortArrow";
import { ICON_BUTTON, TEXT_FIELD } from "@/components/ui/styles";
import { playerPath, RANK_BY_ID } from "@/lib/members/members";
import {
  SORT_OPTIONS,
  toggleSort,
  type RosterRow,
  type SortKey,
  type SortState,
} from "@/lib/members/roster-sort";
import { DAY_FORMS, pluralRu } from "@/lib/plural";
import type { AbsenceRules } from "@/lib/settings/settings";
import { PlayerTags } from "./PlayerTags";
import { RankAvatar, RankBadge } from "./RankBadge";
import { ActivityStrip, Attendance, LastSeen } from "./roster-parts";

/**
 * Each column shows once the table is wide enough for it. It's the table and not the window that
 * counts, as a sheet may take some of the room. Below all of them it's a list of two-line items.
 */
const CELLS = {
  name: "pr-2 pl-4",
  rank: "hidden w-32 px-2 @min-[560px]:table-cell",
  lastLogin: "hidden w-44 px-2 @min-[560px]:table-cell",
  activity: "hidden w-34 px-2 @min-[690px]:table-cell",
  attendance: "hidden w-30 px-2 @min-[770px]:table-cell",
  daysInClan: "hidden w-26 px-2 @min-[880px]:table-cell",
  note: "hidden w-[20%] px-2 @min-[1100px]:table-cell",
  menu: "w-14 pr-2",
};

const COLUMNS: { id: SortKey; label: string; title?: string }[] = [
  { id: "name", label: "Игрок" },
  { id: "rank", label: "Звание" },
  { id: "lastLogin", label: "Последний вход" },
  {
    id: "activity",
    label: "Активность",
    title: "В какие из последних 14 дней игрок заходил",
  },
  {
    id: "attendance",
    label: "Явка на КВ",
    title: "Доля этапов обязательных КВ за 30 дней, на которых игрок был",
  },
  { id: "daysInClan", label: "В клане" },
];

const HEADER =
  "sticky top-16 z-1 h-12 bg-surface-container text-left text-label-medium text-on-surface-variant";

type Shared = {
  me: string;
  rules: AbsenceRules;
  now: number;
  canEditTags: boolean;
  /** Also to see them. */
  canEditNotes: boolean;
  /** `isByKey` if it was the keyboard, and so the sheet should get the focus. */
  onOpen: (name: string, isByKey: boolean) => void;
  onEditTags: (name: string) => void;
  onEditNote: (name: string) => void;
  onCopyName: (name: string) => void;
};

/** Of a player's row, to scroll to it or to move the focus there. */
export const rowId = (name: string) => `player-${name}`;

export function MembersTable({
  rows,
  openName,
  sort,
  onSortChange,
  children,
  ...shared
}: {
  rows: RosterRow[];
  /** Whose sheet is open. */
  openName: string | null;
  sort: SortState;
  onSortChange: (sort: SortState) => void;
  /** In place of the rows if there are none. */
  children: ReactNode;
} & Shared) {
  return (
    <section
      aria-label="Игроки"
      className="@container min-w-0 flex-1 overflow-clip rounded-md bg-surface-container-low"
    >
      <div className="flex h-14 items-center justify-between gap-3 bg-surface-container pr-2 pl-4 @min-[560px]:hidden">
        <span className="text-label-large whitespace-nowrap text-on-surface-variant">
          <span className="font-mono">{rows.length}</span>{" "}
          {pluralRu(rows.length, ["игрок", "игрока", "игроков"])}
        </span>
        <SortSelect sort={sort} onChange={onSortChange} />
      </div>
      <table className="w-full table-fixed border-collapse text-left text-body-medium">
        <thead className="hidden @min-[560px]:table-header-group">
          <tr>
            {COLUMNS.map((column) => (
              <ColumnHeader
                key={column.id}
                {...column}
                sort={sort}
                onSort={() => onSortChange(toggleSort(sort, column.id))}
              />
            ))}
            {shared.canEditNotes && (
              <th scope="col" className={`${HEADER} ${CELLS.note}`}>
                Заметка
              </th>
            )}
            <th scope="col" className={`${HEADER} ${CELLS.menu}`}>
              <span className="sr-only">Действия</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <MemberRow
              key={row.name}
              row={row}
              isOpen={row.name === openName}
              {...shared}
            />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && children}
    </section>
  );
}

function ColumnHeader({
  id,
  label,
  title,
  sort,
  onSort,
}: {
  id: SortKey;
  label: string;
  title?: string;
  sort: SortState;
  onSort: () => void;
}) {
  const isSorted = sort.key === id;
  const isAscending = sort.dir === "asc";
  return (
    <th
      scope="col"
      aria-sort={
        isSorted ? (isAscending ? "ascending" : "descending") : undefined
      }
      className={`${HEADER} ${CELLS[id]}`}
    >
      <button
        type="button"
        title={title}
        onClick={onSort}
        className="-mx-2 inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border-0 bg-transparent state-layer px-2 whitespace-nowrap"
      >
        {label}
        {isSorted && <SortArrow isAscending={isAscending} />}
      </button>
    </th>
  );
}

/** For the list, which has no columns to sort by. */
function SortSelect({
  sort,
  onChange,
}: {
  sort: SortState;
  onChange: (sort: SortState) => void;
}) {
  const index = SORT_OPTIONS.findIndex(
    (option) => option.sort.key === sort.key && option.sort.dir === sort.dir,
  );
  return (
    <select
      aria-label="Сортировка"
      value={index}
      onChange={(event) =>
        onChange(SORT_OPTIONS[Number(event.target.value)].sort)
      }
      className={`${TEXT_FIELD} h-10 min-w-0 px-2`}
    >
      {/* The columns sort in some ways that aren't offered here. */}
      {index === -1 && <option value={-1}>По столбцу</option>}
      {SORT_OPTIONS.map(({ label }, i) => (
        <option key={label} value={i}>
          {label}
        </option>
      ))}
    </select>
  );
}

const stopPropagation = (event: MouseEvent) => event.stopPropagation();

function MemberRow({
  row,
  isOpen,
  me,
  rules,
  now,
  canEditTags,
  canEditNotes,
  onOpen,
  onEditTags,
  onEditNote,
  onCopyName,
}: { row: RosterRow; isOpen: boolean } & Shared) {
  const { name, rank } = row;
  const href = playerPath(name);
  const lastSeen = <LastSeen member={row} rules={rules} now={now} />;
  return (
    <tr
      id={rowId(name)}
      data-player={name}
      onClick={(event) => onOpen(name, event.detail === 0)}
      className={`cursor-pointer scroll-mt-28 scroll-mb-20 border-t border-solid border-outline-variant/50 state-layer ${
        isOpen
          ? "bg-secondary-container text-on-secondary-container"
          : name === me
            ? "bg-mine"
            : ""
      }`}
    >
      <th
        scope="row"
        className={`py-3 font-normal @min-[560px]:h-12 @min-[560px]:py-1 ${CELLS.name}`}
      >
        <div className="flex items-center gap-4">
          <span className="@min-[560px]:hidden">
            <RankAvatar rank={rank} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Link
                href={href}
                prefetch={false}
                aria-current={isOpen ? "true" : undefined}
                onClick={(event) => {
                  // The row opens the sheet. With a key held it's a link like any other.
                  const { altKey, ctrlKey, metaKey, shiftKey } = event;
                  if (altKey || ctrlKey || metaKey || shiftKey) {
                    event.stopPropagation();
                  } else {
                    event.preventDefault();
                  }
                }}
                className={`max-w-full truncate text-body-large no-underline @min-[560px]:text-body-medium ${name === me ? "font-bold" : "font-medium"}`}
              >
                {name}
              </Link>
              <PlayerTags tags={row.tags} />
            </div>
            <div className="flex items-center gap-1.5 text-on-surface-variant @min-[560px]:hidden">
              {lastSeen}
              <span className="truncate">
                · {RANK_BY_ID[rank]?.label ?? rank}
              </span>
            </div>
          </div>
        </div>
      </th>
      <td className={CELLS.rank}>
        <RankBadge rank={rank} />
      </td>
      <td className={CELLS.lastLogin}>
        {lastSeen}
        {/* Level with the text, past the sign of the status. */}
        <div className={`${MONO_DATE} pl-5.5`}>
          <LocalTime value={row.lastLogin} format="dateTime" />
        </div>
      </td>
      <td className={CELLS.activity}>
        {row.activity && <ActivityStrip statuses={row.activity} />}
      </td>
      <td className={CELLS.attendance}>
        <Attendance wars={row.wars} />
      </td>
      <td className={CELLS.daysInClan}>
        <span className="font-mono">{row.daysInClan}</span>{" "}
        {pluralRu(row.daysInClan, DAY_FORMS)}
        <div className={MONO_DATE}>
          <LocalTime value={row.joinTime} format="date" />
        </div>
      </td>
      {canEditNotes && (
        <td className={CELLS.note} onClick={stopPropagation}>
          <NoteField
            key={row.note}
            initialValue={row.note ?? ""}
            label={`Заметка: ${name}`}
            updatedBy={row.noteUpdatedBy}
            onSave={(value) => saveMemberNote(name, value)}
          />
        </td>
      )}
      <td className={CELLS.menu} onClick={stopPropagation}>
        <Menu
          label={`Действия: ${name}`}
          button={<Icon path={MORE_VERT} />}
          buttonClassName={`${ICON_BUTTON} size-10`}
        >
          <MenuItem icon={PERSON} href={href}>
            Профиль
          </MenuItem>
          <MenuItem icon={BACKPACK} href={`${href}#gear`}>
            Снаряжение
          </MenuItem>
          {canEditTags && (
            <MenuItem icon={LABEL} onClick={() => onEditTags(name)}>
              Пометки
            </MenuItem>
          )}
          {canEditNotes && (
            <MenuItem icon={EDIT_NOTE} onClick={() => onEditNote(name)}>
              Заметка
            </MenuItem>
          )}
          <MenuItem icon={CONTENT_COPY} onClick={() => onCopyName(name)}>
            Скопировать ник
          </MenuItem>
        </Menu>
      </td>
    </tr>
  );
}

const MONO_DATE = "font-mono text-body-small text-on-surface-variant";
