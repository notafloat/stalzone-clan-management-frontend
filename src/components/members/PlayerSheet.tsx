"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { GearSummary } from "@/components/gear/GearChips";
import { LocalTime } from "@/components/LocalTime";
import { MemberNoteBox } from "@/components/player/MemberNoteBox";
import { Icon } from "@/components/ui/Icon";
import { CHEVRON_LEFT, CHEVRON_RIGHT, LABEL } from "@/components/ui/icons";
import { ModalSheet, SheetHeader } from "@/components/ui/ModalSheet";
import { button, chip, ICON_BUTTON } from "@/components/ui/styles";
import { NOTE_AUDIENCE } from "@/lib/members/access";
import { countActive } from "@/lib/members/activity";
import type { GameStats } from "@/lib/members/game-stats";
import { playerPath, RANK_BY_ID } from "@/lib/members/members";
import type { RosterMember } from "@/lib/members/roster-sort";
import { DAY_FORMS, pluralRu } from "@/lib/plural";
import type { AbsenceRules } from "@/lib/settings/settings";
import { ActivityDays } from "./ActivityDays";
import { PlayerTags } from "./PlayerTags";
import { RankAvatar } from "./RankBadge";
import { Attendance, LastSeen, warsSummary } from "./roster-parts";
import { usePlayerDetails } from "./use-player-details";

type DetailsProps = {
  player: RosterMember;
  /** The days of `player.activity`. */
  days: string[];
  rules: AbsenceRules;
  now: number;
  canEditTags: boolean;
  /** Also to see them. */
  canEditNotes: boolean;
  /** Whether the sheet was opened to write a note. */
  startsWithNote: boolean;
  onEditTags: () => void;
};

/** A player's details: beside the roster if `isDocked`, and otherwise over the page. */
export function PlayerSheet({
  isDocked,
  ref,
  position,
  previous,
  next,
  onOpen,
  onClose,
  ...details
}: {
  isDocked: boolean;
  /** The docked sheet, to move the focus to. */
  ref: Ref<HTMLElement>;
  /** Which one in the list it is. */
  position: string;
  /** Who is before and after them there. */
  previous?: string;
  next?: string;
  onOpen: (name: string) => void;
  onClose: () => void;
} & DetailsProps) {
  const { player } = details;
  const label = `Игрок ${player.name}`;
  const content = (
    <>
      <SheetHeader
        onClose={onClose}
        actions={
          <>
            <NeighbourButton
              name={previous}
              label="Предыдущий игрок"
              icon={CHEVRON_LEFT}
              onOpen={onOpen}
            />
            <NeighbourButton
              name={next}
              label="Следующий игрок"
              icon={CHEVRON_RIGHT}
              onOpen={onOpen}
            />
          </>
        }
      >
        <div className="pt-1 font-mono text-label-large text-on-surface-variant">
          {position}
        </div>
      </SheetHeader>
      <Details key={player.name} {...details} />
    </>
  );

  return isDocked ? (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      className="sticky top-20 max-h-[calc(100dvh-96px)] w-90 flex-none overflow-y-auto rounded-lg bg-surface-container-low transition duration-300 ease-emphasized-decelerate outline-none motion-reduce:transition-none starting:translate-x-6 starting:opacity-0"
    >
      {content}
    </aside>
  ) : (
    <ModalSheet label={label} onClose={onClose}>
      {content}
    </ModalSheet>
  );
}

function NeighbourButton({
  name,
  label,
  icon,
  onOpen,
}: {
  name: string | undefined;
  label: string;
  icon: string;
  onOpen: (name: string) => void;
}) {
  return (
    <button
      type="button"
      title={name}
      aria-label={label}
      disabled={!name}
      onClick={() => name && onOpen(name)}
      className={`${ICON_BUTTON} size-10`}
    >
      <Icon path={icon} />
    </button>
  );
}

function Details({
  player,
  days,
  rules,
  now,
  canEditTags,
  canEditNotes,
  startsWithNote,
  onEditTags,
}: DetailsProps) {
  const { details, isLoading } = usePlayerDetails(player.name);
  const { tags, activity, wars } = player;
  const noteRef = useRef<HTMLDivElement>(null);

  // After a modal sheet has opened, as that takes the focus.
  useEffect(() => {
    if (startsWithNote) noteRef.current?.querySelector("textarea")?.focus();
  }, [startsWithNote]);

  return (
    <div className="flex flex-col gap-6 px-4 pb-6">
      <div className="flex flex-col items-start gap-4">
        <div className="flex max-w-full items-center gap-4">
          <RankAvatar rank={player.rank} size="large" />
          <div className="min-w-0">
            <h2 className="text-title-large wrap-anywhere">{player.name}</h2>
            <div className="text-body-medium text-on-surface-variant">
              {RANK_BY_ID[player.rank]?.label ?? player.rank}
            </div>
          </div>
        </div>
        {(tags.length > 0 || canEditTags) && (
          <div className="flex flex-wrap items-center gap-2">
            <PlayerTags tags={tags} size="large" />
            {canEditTags && (
              <button
                type="button"
                onClick={onEditTags}
                className={chip(false)}
              >
                <Icon path={LABEL} size={18} />
                {tags.length > 0 ? "Изменить" : "Добавить пометку"}
              </button>
            )}
          </div>
        )}
        <Link href={playerPath(player.name)} className={button("tonal")}>
          Открыть профиль
        </Link>
      </div>

      <dl className="flex flex-col gap-3 text-body-medium">
        <Fact label="Последний вход">
          <LastSeen member={player} rules={rules} now={now} />
          <Supporting isMono>
            <LocalTime value={player.lastLogin} format="dateTime" />
          </Supporting>
        </Fact>
        <Fact label="В клане">
          <span className="font-mono">{player.daysInClan}</span>{" "}
          {pluralRu(player.daysInClan, DAY_FORMS)}
          <Supporting isMono>
            <LocalTime value={player.joinTime} format="date" />
          </Supporting>
        </Fact>
        <Fact label="Явка на КВ за 30 дней">
          <Attendance wars={wars} />
          <Supporting>{wars ? warsSummary(wars) : "КВ не было"}</Supporting>
        </Fact>
      </dl>

      {activity && (
        <Section title="Активность" aside={activitySummary(activity)}>
          <ActivityDays days={days} statuses={activity} />
        </Section>
      )}

      <Section title="Статистика из игры">
        {isLoading ? (
          <Placeholder />
        ) : details?.stats ? (
          <Stats {...details.stats} />
        ) : (
          <Missing>Статистика недоступна</Missing>
        )}
      </Section>

      <Section title="Снаряжение">
        {isLoading ? (
          <Placeholder />
        ) : details?.gear ? (
          <GearSummary row={details.gear} />
        ) : (
          <Missing>Снаряжение недоступно</Missing>
        )}
      </Section>

      {canEditNotes && (
        <Section title="Заметка" aside={NOTE_AUDIENCE}>
          <div ref={noteRef}>
            <MemberNoteBox
              key={player.note}
              name={player.name}
              initialValue={player.note ?? ""}
            />
          </div>
        </Section>
      )}
    </div>
  );
}

function activitySummary(statuses: NonNullable<RosterMember["activity"]>) {
  const { active, known } = countActive(statuses);
  return `${active} из ${known} ${pluralRu(known, ["дня", "дней", "дней"])}`;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Supporting({
  isMono,
  children,
}: {
  isMono?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`text-body-small text-on-surface-variant ${isMono ? "font-mono" : ""}`}
    >
      {children}
    </div>
  );
}

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-title-small">{title}</h3>
        {aside && (
          <span className="text-body-small text-on-surface-variant">
            {aside}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

const Placeholder = () => (
  <div
    role="status"
    aria-label="Загрузка"
    className="h-14 animate-pulse rounded-sm bg-surface-container-high"
  />
);

const Missing = ({ children }: { children: string }) => (
  <div className="text-body-medium text-on-surface-variant">{children}</div>
);

const formatNumber = (value: number | null, digits = 0) =>
  value === null
    ? "—"
    : value.toLocaleString("ru-RU", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });

function Stats({ kills, deaths, killDeathRatio, hoursPlayed }: GameStats) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {[
        { label: "Убийства", value: formatNumber(kills) },
        { label: "Смерти", value: formatNumber(deaths) },
        { label: "K/D", value: formatNumber(killDeathRatio, 2) },
        { label: "Часов в игре", value: formatNumber(hoursPlayed) },
      ].map(({ label, value }) => (
        <div key={label} className="rounded-sm bg-surface-container px-3 py-2">
          <dt className="text-body-small text-on-surface-variant">{label}</dt>
          <dd className="font-mono text-title-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
