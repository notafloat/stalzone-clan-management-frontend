import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Panel, PanelAsideText } from "@/components/clan/Panel";
import { GearPanel } from "@/components/gear/GearPanel";
import { LocalTime } from "@/components/LocalTime";
import { PlayerTags } from "@/components/members/PlayerTags";
import { RankAvatar, RankBadge } from "@/components/members/RankBadge";
import { StatCard, StatGrid } from "@/components/StatCard";
import { ListLink } from "@/components/layout/ListLink";
import { Icon } from "@/components/ui/Icon";
import { ARROW_BACK, CHEVRON_LEFT, CHEVRON_RIGHT } from "@/components/ui/icons";
import { button } from "@/components/ui/styles";
import { daysBetween } from "@/lib/dates";
import { getDb } from "@/lib/db/client";
import { getEditablePlayers, getPlayerGear } from "@/lib/gear/store";
import { logFailure } from "@/lib/log-failure";
import { getGameStats } from "@/lib/members/game-stats";
import { NOTE_AUDIENCE } from "@/lib/members/access";
import {
  allianceLabel,
  ABSENCE_STYLES,
  absenceFlag,
  playerPath,
  REGION,
  type MemberData,
} from "@/lib/members/members";
import {
  getCurrentMembership,
  getPermissions,
  getPublicProfile,
  getRoster,
} from "@/lib/members/roster";
import {
  findPlayerByName,
  getActivityDays,
  getMemberNotes,
  getPlayerEvents,
} from "@/lib/members/store";
import { knownTags } from "@/lib/members/tags";
import { DAY_FORMS, pluralRu } from "@/lib/plural";
import { getAbsenceRules, getTrackingStart } from "@/lib/settings/store";
import type { Lineup } from "@/lib/squads/lineup";
import { getLineup } from "@/lib/squads/store";
import { EditTagsButton } from "./EditTagsButton";
import { MemberNoteBox } from "./MemberNoteBox";
import { ActivityGrid, RankHistory } from "./PlayerSections";

export type PlayerParams = Promise<{ name: string }>;

const numberFormat = new Intl.NumberFormat("ru-RU");
const ratioFormat = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatDays = (days: number) => `${days} ${pluralRu(days, DAY_FORMS)}`;

function decodeName(raw: string) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function lineupPlace(lineup: Lineup, name: string) {
  const squad = lineup.squads.find(({ players }) => players.includes(name));
  if (squad) {
    return {
      value: squad.name,
      hint: `${squad.players.length}/${squad.size} в отряде`,
    };
  }
  const absence = lineup.absentReason.find((entry) => entry.name === name);
  if (absence) return { value: "отсутствует", hint: "по причине" };
  if (lineup.absentNo.includes(name)) {
    return { value: "отсутствует", hint: "без причины" };
  }
  return { value: "не распределён", hint: "в общем составе" };
}

function PlayerHeading({
  name,
  avatar,
  supporting,
  children,
}: {
  name: string;
  avatar?: ReactNode;
  supporting: string;
  /** The rank and whatever else is said of the player. */
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-4">
      {avatar}
      <div className="min-w-0 flex-1">
        <h1 className="text-headline-small wrap-anywhere medium:text-headline-medium">
          {name}
        </h1>
        <div className="mt-1 text-body-medium text-on-surface-variant">
          {supporting}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>
      </div>
    </div>
  );
}

function NeighbourLink({
  member,
  direction,
}: {
  member: MemberData;
  direction: "prev" | "next";
}) {
  const isPrev = direction === "prev";
  const label = `${isPrev ? "Предыдущий" : "Следующий"}: ${member.name}`;
  return (
    <Link
      href={playerPath(member.name)}
      aria-label={label}
      title={label}
      className={`${button("outlined", "small")} min-w-0 max-medium:px-1.5 ${isPrev ? "pl-2" : "pr-2"}`}
    >
      {isPrev && <Icon path={CHEVRON_LEFT} size={18} />}
      <span className="truncate max-medium:hidden">{member.name}</span>
      {!isPrev && <Icon path={CHEVRON_RIGHT} size={18} />}
    </Link>
  );
}

export async function PlayerProfile({ params }: { params: PlayerParams }) {
  await connection();
  const name = decodeName((await params).name);
  const path = playerPath(name);

  const [membership, members] = await Promise.all([
    getCurrentMembership(path),
    getRoster(path, { lastLogins: false }),
  ]);
  const { clan } = membership;
  const clanLabel = `[${clan.info.tag}] ${clan.info.name}`;
  const backLink = (
    <ListLink
      href="/members"
      className={`${button("text", "small")} -ml-2 flex-none pl-2`}
    >
      <Icon path={ARROW_BACK} size={18} />
      Состав клана
    </ListLink>
  );

  const db = getDb();
  const record = db
    ? await findPlayerByName(db, name).catch(logFailure("load the player"))
    : null;
  const events =
    db && record
      ? await getPlayerEvents(db, record.uuid).catch(
          logFailure("load the events"),
        )
      : null;

  const index = members.findIndex((member) => member.name === name);
  if (index === -1) {
    return (
      <>
        {backLink}
        <PlayerHeading
          name={name}
          supporting={`Сейчас не состоит в ${clanLabel}`}
        >
          <span className="inline-flex h-6 items-center rounded-full bg-surface-container-highest px-2.5 text-label-medium text-on-surface">
            Не в клане
          </span>
        </PlayerHeading>
        {record && (
          <RankHistory events={events ?? []} title="История в клане" />
        )}
      </>
    );
  }

  const previous = members[(index - 1 + members.length) % members.length];
  const next = members[(index + 1) % members.length];
  const member = await withLastLogin(members[index]);
  const { daysSinceLastLogin: daysAway, daysInClan } = member;
  const rules = await getAbsenceRules();
  const flag = absenceFlag(member, rules);

  const permissions = await getPermissions(membership);
  const [activeDays, gear, trackingStart, saved, notes] = await Promise.all([
    db && record
      ? getActivityDays(db, record.uuid).catch(logFailure("load the activity"))
      : null,
    db && record
      ? Promise.all([
          getPlayerGear(db, record.uuid),
          getEditablePlayers(db, membership.session, permissions),
        ]).catch(logFailure("load the gear"))
      : null,
    getTrackingStart(),
    db ? getLineup(db).catch(logFailure("load the lineup")) : null,
    // Fetched only after this check, so that notes never reach anyone else's browser.
    db && permissions.has("notes")
      ? getMemberNotes(db).catch(logFailure("load the notes"))
      : null,
  ]);
  const place = saved && lineupPlace(saved.lineup, name);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        {backLink}
        {members.length > 1 && (
          <div className="flex min-w-0 gap-2">
            <NeighbourLink member={previous} direction="prev" />
            <NeighbourLink member={next} direction="next" />
          </div>
        )}
      </div>

      <PlayerHeading
        name={name}
        avatar={<RankAvatar rank={member.rank} size="large" />}
        supporting={`${clanLabel} · ${allianceLabel(clan.info.alliance)} · ${REGION}`}
      >
        <RankBadge rank={member.rank} />
        {flag && (
          <span
            className={`inline-flex h-6 items-center rounded-full px-2.5 text-label-medium first-letter:uppercase ${ABSENCE_STYLES[flag].className}`}
          >
            {ABSENCE_STYLES[flag].label}
          </span>
        )}
        <PlayerTags tags={member.tags} size="large" />
        {db && permissions.has("tags") && (
          <EditTagsButton
            name={name}
            tags={member.tags}
            known={knownTags(members)}
          />
        )}
      </PlayerHeading>

      <StatGrid>
        <StatCard
          label="В клане с"
          value={<LocalTime value={member.joinTime} format="date" />}
          valueClassName="font-mono"
          hint={formatDays(daysInClan)}
        />
        <StatCard
          label="Последний вход"
          value={<LocalTime value={member.lastLogin} format="dateTime" />}
          valueClassName="font-mono"
          hint={
            daysAway === null
              ? "нет данных"
              : daysAway === 0
                ? "менее суток назад"
                : `${formatDays(daysAway)} назад`
          }
        />
        <StatCard
          label="Не заходил"
          value={daysAway === null ? "—" : formatDays(daysAway)}
          hint={
            !flag
              ? "в норме"
              : daysAway === null
                ? "вход неизвестен"
                : `порог: ${flag === "crit" ? rules.crit : rules.warn} дн.`
          }
          valueClassName={
            flag === "crit"
              ? "text-error"
              : flag === "warn"
                ? "text-warning"
                : ""
          }
        />
        {place && saved && (
          <StatCard
            label={
              saved.lineup.event === "Сбор"
                ? "Сбор"
                : `Сбор · ${saved.lineup.event}`
            }
            value={place.value}
            hint={place.hint}
          />
        )}
      </StatGrid>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[1.5_1_460px] flex-col gap-4">
          {activeDays && (
            <ActivityGrid
              activeDays={activeDays}
              joinedAt={member.joinTime}
              trackingStart={trackingStart}
              now={new Date()}
            />
          )}
          {record && gear && (
            <GearPanel
              player={{ uuid: record.uuid, name }}
              gear={gear[0]}
              editable={gear[1]}
            />
          )}
          <Panel
            title="Статистика из игры"
            aside={<PanelAsideText>STALZONE API</PanelAsideText>}
            className=""
          >
            <Suspense
              fallback={
                <div className="mx-4 mb-4 h-12 animate-pulse rounded-sm bg-surface-container" />
              }
            >
              <GameStats name={name} />
            </Suspense>
          </Panel>
        </div>
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          {events && <RankHistory events={events} />}
          {notes && (
            <Panel
              title="Заметка"
              aside={<PanelAsideText>{NOTE_AUDIENCE}</PanelAsideText>}
              className=""
            >
              <div className="px-4 pb-4">
                <MemberNoteBox
                  name={name}
                  initialValue={notes.get(name)?.note ?? ""}
                />
              </div>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

/** Tracker data has every login; only a roster straight from the API needs this lookup. */
async function withLastLogin(member: MemberData): Promise<MemberData> {
  if (member.lastLogin) return member;
  const profile = await getPublicProfile(member.name).catch(() => null);
  if (!profile?.lastLogin) return member;
  return {
    ...member,
    lastLogin: new Date(profile.lastLogin),
    daysSinceLastLogin: daysBetween(profile.lastLogin),
  };
}

/** Stats aren't tracked, so they load on their own and don't hold up the page. */
async function GameStats({ name }: { name: string }) {
  const profile = await getPublicProfile(name).catch(() => null);
  const stats = profile && getGameStats(profile);

  if (!stats) {
    return (
      <div className="px-4 pb-4 text-body-medium text-on-surface-variant">
        Статистика недоступна
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-4 px-4 pb-4 medium:grid-cols-4">
      <GameStat label="Убийства" value={formatCount(stats.kills)} />
      <GameStat label="Смерти" value={formatCount(stats.deaths)} />
      <GameStat
        label="K/D"
        value={
          stats.killDeathRatio === null
            ? "—"
            : ratioFormat.format(stats.killDeathRatio)
        }
      />
      <GameStat
        label="Время в игре"
        value={
          stats.hoursPlayed === null
            ? "—"
            : `${numberFormat.format(stats.hoursPlayed)} ч`
        }
      />
    </div>
  );
}

function formatCount(value: number | null) {
  return value === null ? "—" : numberFormat.format(value);
}

function GameStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-body-small text-on-surface-variant">{label}</div>
      <div className="mt-1 font-mono text-title-large">{value}</div>
    </div>
  );
}
