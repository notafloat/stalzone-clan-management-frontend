"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { ARROW_BACK, CHEVRON_LEFT, CHEVRON_RIGHT } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchField } from "@/components/ui/SearchField";
import { button, ICON_BUTTON, TEXT_FIELD } from "@/components/ui/styles";
import {
  ABSENCE_MARK_STYLES,
  cycleStage,
  shortDate,
  STAGE_STYLES,
  summarize,
  toggleAbsent,
  weekdayOf,
  withReason,
  withWhy,
  type KvMark,
  type KvWar,
} from "@/lib/kv/kv";
import type { KvPlayer } from "@/lib/kv/store";
import { playerPath } from "@/lib/members/members";
import type { MarkUpdates } from "./KvView";
import { KvScreenshotImport } from "./KvScreenshotImport";
import type { BattleStats } from "@/lib/kv/match-names";

type PlayerBattle = Partial<Record<number, BattleStats>>;

/** The stats from every stage that has them, added up; each stage is in the tooltip. */
function BattleLine({ battle }: { battle?: PlayerBattle }) {
  const stages = Object.entries(battle ?? {}).sort(
    ([a], [b]) => Number(a) - Number(b),
  );
  if (stages.length === 0) return null;
  const total = { kills: 0, deaths: 0, assists: 0, score: 0 };
  for (const [, stats] of stages) {
    if (!stats) continue;
    total.kills += stats.kills;
    total.deaths += stats.deaths;
    total.assists += stats.assists;
    total.score += stats.score;
  }
  const title = stages
    .map(
      ([stage, stats]) =>
        `Этап ${Number(stage) + 1}: убийства ${stats?.kills}, смерти ${stats?.deaths}, помощь ${stats?.assists}, счёт ${stats?.score}`,
    )
    .join("\n");
  return (
    <div
      data-battle
      title={title}
      className="mt-0.5 font-mono text-body-small text-on-surface-variant"
    >
      У/С/П {total.kills}/{total.deaths}/{total.assists} · счёт {total.score}
    </div>
  );
}

const WEEKDAYS = [
  "понедельник",
  "вторник",
  "среда",
  "четверг",
  "пятница",
  "суббота",
  "воскресенье",
];
const STAGES = [0, 1, 2];
const GRID = "grid-cols-[minmax(180px,1fr)_repeat(3,96px)_minmax(220px,1fr)]";
const TOOL_BUTTON = button("outlined", "small");

const STATUS_FILTERS = [
  { id: "all", label: "Все" },
  { id: "unmarked", label: "Без отметки" },
  { id: "came", label: "Были" },
  { id: "left", label: "Выходили" },
  { id: "absent", label: "Не были" },
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number]["id"];

const SORTS = [
  { id: "squads", label: "По отрядам" },
  { id: "name", label: "По нику" },
  { id: "unmarked", label: "Сначала без отметки" },
] as const;
type Sort = (typeof SORTS)[number]["id"];

const isUnmarked = (mark: KvMark) =>
  !mark.absence && mark.stages.some((stage) => !stage);

function matchesStatus(mark: KvMark, status: StatusFilter) {
  switch (status) {
    case "unmarked":
      return isUnmarked(mark);
    case "came":
      return summarize(mark).kind === "came";
    case "left":
      return !mark.absence && mark.stages.includes("left");
    case "absent":
      return (
        Boolean(mark.absence) || mark.stages.every((stage) => stage === "off")
      );
    default:
      return true;
  }
}

const FILTER_FIELD = `${TEXT_FIELD} h-10 px-3`;

/** A mark that a press changes; without the right to mark it is only a label. */
const STATE_BUTTON =
  "cursor-pointer state-layer text-label-large disabled:cursor-default";

type RowProps = {
  player: KvPlayer;
  squad?: string;
  battle?: PlayerBattle;
  mark: KvMark;
  isMe: boolean;
  isFocused: boolean;
  canEdit: boolean;
  onChange: (mark: KvMark) => void;
};

/** The focused row is the one whose mark was chosen in the table of all wars. */
function rowBackground(isFocused: boolean, isMe: boolean) {
  if (isFocused) return "bg-secondary-container/60";
  return isMe ? "bg-mine" : "bg-surface-container-low";
}

function StageButton({
  mark,
  stage,
  canEdit,
  isLarge,
  onChange,
}: {
  mark: KvMark;
  stage: number;
  canEdit: boolean;
  isLarge?: boolean;
  onChange: (mark: KvMark) => void;
}) {
  const value = mark.stages[stage];
  const style = value ? STAGE_STYLES[value] : null;
  return (
    <button
      type="button"
      disabled={!canEdit}
      data-stage={stage}
      aria-label={`Этап ${stage + 1}: ${style?.label ?? "без отметки"}`}
      onClick={() => onChange(cycleStage(mark, stage))}
      className={`${STATE_BUTTON} flex flex-col items-center justify-center border p-0 ${
        isLarge ? "h-13 rounded-md" : "h-8 w-21 rounded-full"
      } ${
        value
          ? "border-solid border-transparent"
          : "border-dashed border-outline bg-transparent text-on-surface-variant"
      }`}
      style={{ backgroundColor: style?.soft, color: style?.text }}
    >
      {isLarge && <span className="text-label-small">Этап {stage + 1}</span>}
      <span>{style?.label ?? "—"}</span>
    </button>
  );
}

function AbsentButton({
  mark,
  canEdit,
  isLarge,
  onChange,
}: {
  mark: KvMark;
  canEdit: boolean;
  isLarge?: boolean;
  onChange: (mark: KvMark) => void;
}) {
  const kind = summarize(mark).kind === "reason" ? "reason" : "no";
  const style = ABSENCE_MARK_STYLES[kind];
  return (
    <button
      type="button"
      disabled={!canEdit}
      title={canEdit ? "Нажмите, чтобы снять отметку" : undefined}
      onClick={() => onChange(toggleAbsent(mark))}
      className={`${STATE_BUTTON} w-full border-0 ${
        isLarge ? "h-13 rounded-md" : "h-8 rounded-full"
      }`}
      style={{ backgroundColor: style.soft, color: style.text }}
    >
      Не пришёл · {kind === "reason" ? "по причине" : "без причины"}
    </button>
  );
}

function RowExtras({
  mark,
  canEdit,
  name,
  isLarge,
  onChange,
}: {
  mark: KvMark;
  canEdit: boolean;
  name: string;
  isLarge?: boolean;
  onChange: (mark: KvMark) => void;
}) {
  const isAbsent = Boolean(mark.absence);
  const hasLeft = !isAbsent && mark.stages.includes("left");
  const text = isAbsent ? mark.reason : mark.why;

  if (!canEdit) {
    return text ? (
      <span className="text-body-medium text-on-surface-variant">{text}</span>
    ) : null;
  }
  if (isAbsent || hasLeft) {
    return (
      <input
        value={text}
        maxLength={200}
        aria-label={`${isAbsent ? "Причина" : "Почему вышел"}: ${name}`}
        placeholder={
          isAbsent ? "причина (пусто — без причины)" : "почему вышел"
        }
        onChange={(event) =>
          onChange(
            isAbsent
              ? withReason(mark, event.target.value)
              : withWhy(mark, event.target.value),
          )
        }
        className={`${TEXT_FIELD} w-full ${isLarge ? "h-11 px-3 max-expanded:text-body-large" : "h-8 px-2.5"}`}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => onChange(toggleAbsent(mark))}
      className={button("text", "small")}
    >
      Не пришёл
    </button>
  );
}

function DesktopRow({
  player,
  squad,
  battle,
  mark,
  isMe,
  isFocused,
  canEdit,
  onChange,
}: RowProps) {
  return (
    <div
      id={`kv-${player.uuid}`}
      data-player={player.name}
      className={`grid min-h-12 items-center border-t border-solid border-outline-variant/50 ${GRID} ${rowBackground(isFocused, isMe)}`}
    >
      <div className="min-w-0 truncate px-4">
        <Link
          href={playerPath(player.name)}
          className={`text-body-medium text-on-surface no-underline hover:underline ${isMe ? "font-bold" : "font-medium"}`}
        >
          {player.name}
        </Link>
        {squad !== undefined && (
          <span className="ml-2 text-body-small text-on-surface-variant">
            {squad || "не в составе"}
          </span>
        )}
        <BattleLine battle={battle} />
      </div>
      {mark.absence ? (
        <div className="col-span-3 px-1.5">
          <AbsentButton mark={mark} canEdit={canEdit} onChange={onChange} />
        </div>
      ) : (
        STAGES.map((stage) => (
          <div key={stage} className="grid place-items-center">
            <StageButton
              mark={mark}
              stage={stage}
              canEdit={canEdit}
              onChange={onChange}
            />
          </div>
        ))
      )}
      <div className="min-w-0 px-3.5">
        <RowExtras
          mark={mark}
          canEdit={canEdit}
          name={player.name}
          onChange={onChange}
        />
      </div>
    </div>
  );
}

function MobileRow({
  player,
  squad,
  battle,
  mark,
  isMe,
  isFocused,
  canEdit,
  onChange,
}: RowProps) {
  return (
    <div
      id={`kv-${player.uuid}`}
      data-player={player.name}
      className={`flex flex-col gap-2 rounded-md p-3 ${rowBackground(isFocused, isMe)}`}
    >
      <span className="flex min-w-0 items-baseline gap-2">
        <span
          className={`min-w-0 truncate text-body-large ${isMe ? "font-bold" : "font-medium"}`}
        >
          {player.name}
        </span>
        {squad !== undefined && (
          <span className="flex-none text-body-small text-on-surface-variant">
            {squad || "не в составе"}
          </span>
        )}
      </span>
      <BattleLine battle={battle} />
      {mark.absence ? (
        <AbsentButton
          mark={mark}
          canEdit={canEdit}
          isLarge
          onChange={onChange}
        />
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          {STAGES.map((stage) => (
            <StageButton
              key={stage}
              mark={mark}
              stage={stage}
              canEdit={canEdit}
              isLarge
              onChange={onChange}
            />
          ))}
        </div>
      )}
      <RowExtras
        mark={mark}
        canEdit={canEdit}
        name={player.name}
        isLarge
        onChange={onChange}
      />
    </div>
  );
}

export function KvWarDetail({
  date,
  wars,
  marks,
  battle,
  players,
  planOrder,
  me,
  canEdit,
  isMandatory,
  isConfirmed,
  focusUuid,
  isBusy,
  isMobile,
  onBack,
  onNavigate,
  onUpdate,
  onSaveStats,
  onConfirm,
  onDelete,
  onMessage,
}: {
  date: string;
  wars: KvWar[];
  marks: MarkUpdates;
  battle: Record<string, PlayerBattle>;
  players: KvPlayer[];
  planOrder: string[];
  me: string;
  canEdit: boolean;
  isMandatory: boolean;
  isConfirmed: boolean;
  focusUuid?: string;
  isBusy: boolean;
  isMobile: boolean;
  onBack: () => void;
  onNavigate: (date: string) => void;
  onUpdate: (updates: MarkUpdates) => void;
  onSaveStats: (
    stage: number,
    rows: Record<string, BattleStats>,
  ) => Promise<boolean>;
  onConfirm: () => void;
  onDelete: () => void;
  onMessage: (message: string | undefined) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<Sort>("squads");

  useEffect(() => {
    if (focusUuid) {
      document
        .getElementById(`kv-${focusUuid}`)
        ?.scrollIntoView({ block: "center" });
    } else {
      window.scrollTo(0, 0);
    }
  }, [date, focusUuid]);

  const index = wars.findIndex((war) => war.date === date);
  const previous = wars[index - 1]?.date;
  const next = wars[index + 1]?.date;
  const inWar = players.filter(({ uuid }) => marks[uuid]);

  const plans = [
    ...new Set(
      inWar
        .map(({ uuid }) => marks[uuid].plan)
        .sort((a, b) => {
          const order = (plan: string) => {
            if (!plan) return Number.MAX_SAFE_INTEGER;
            const at = planOrder.indexOf(plan);
            return at === -1 ? Number.MAX_SAFE_INTEGER - 1 : at;
          };
          return order(a) - order(b);
        }),
    ),
  ];

  const query = search.trim().toLowerCase();
  const visible = inWar.filter(
    ({ uuid, name }) =>
      (!query || name.toLowerCase().includes(query)) &&
      matchesStatus(marks[uuid], status),
  );
  const isFiltered = Boolean(query) || status !== "all";
  const groups =
    sort === "squads"
      ? plans
          .map((plan) => ({
            key: plan,
            label: plan || "Не в составе",
            players: visible.filter(({ uuid }) => marks[uuid].plan === plan),
            showSquad: false,
          }))
          .filter((group) => group.players.length > 0)
      : [
          {
            key: "all",
            label: isFiltered ? "Найдено" : "Все игроки",
            players: [...visible].sort(
              (a, b) =>
                (sort === "unmarked"
                  ? Number(isUnmarked(marks[b.uuid])) -
                    Number(isUnmarked(marks[a.uuid]))
                  : 0) || a.name.localeCompare(b.name, "ru"),
            ),
            showSquad: true,
          },
        ];
  const cameIn = (group: KvPlayer[]) =>
    group.filter(({ uuid }) => summarize(marks[uuid]).kind === "came").length;

  let came = 0;
  let unmarked = 0;
  const wasAtStage = [0, 0, 0];
  for (const { uuid } of inWar) {
    const mark = marks[uuid];
    if (summarize(mark).kind === "came") came++;
    if (!mark.absence) {
      if (mark.stages.some((stage) => !stage)) unmarked++;
      mark.stages.forEach((stage, i) => {
        if (stage === "in" || stage === "left") wasAtStage[i]++;
      });
    }
  }

  const subtitle = [
    isMandatory ? "Обязательная" : "По желанию, пропуски не считаются",
    `пришли ${came} из ${inWar.length}`,
    ...(isConfirmed
      ? ["подтверждена"]
      : [
          unmarked ? `без отметки ${unmarked}` : "всё отмечено",
          "не подтверждена",
        ]),
  ].join(" · ");

  const cycleHint = "Нажмите на этап: Был → Вышел → Не был.";
  const hint = !canEdit
    ? "Только просмотр: отметки ставят те, у кого есть доступ."
    : isConfirmed
      ? cycleHint
      : `${cycleHint} При подтверждении всем без отметки поставится «Не был».`;

  function markAllIn() {
    const updates: MarkUpdates = {};
    for (const { uuid } of inWar) {
      const mark = marks[uuid];
      if (mark.plan && !mark.absence && mark.stages.some((stage) => !stage)) {
        updates[uuid] = {
          ...mark,
          stages: mark.stages.map((stage) => stage ?? "in"),
        };
      }
    }
    const count = Object.keys(updates).length;
    if (count) onUpdate(updates);
    onMessage(
      count
        ? `«Был» поставлено игрокам из состава: ${count}`
        : "У всех из состава этапы уже отмечены",
    );
  }

  return (
    <>
      <PageHeader
        title={`КВ · ${WEEKDAYS[weekdayOf(date)]}, ${shortDate(date)}`}
        supporting={subtitle}
      >
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onBack}
            className={button("text", "small")}
          >
            <Icon path={ARROW_BACK} size={18} />
            Активность
          </button>
          <button
            type="button"
            title="Предыдущая КВ"
            aria-label="Предыдущая КВ"
            disabled={!previous}
            onClick={() => previous && onNavigate(previous)}
            className={`${ICON_BUTTON} size-10`}
          >
            <Icon path={CHEVRON_LEFT} />
          </button>
          <button
            type="button"
            title="Следующая КВ"
            aria-label="Следующая КВ"
            disabled={!next}
            onClick={() => next && onNavigate(next)}
            className={`${ICON_BUTTON} size-10`}
          >
            <Icon path={CHEVRON_RIGHT} />
          </button>
          {canEdit && !isConfirmed && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onConfirm}
              className={`${button("filled")} ml-1`}
            >
              Подтвердить явку
            </button>
          )}
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-body-medium text-on-surface-variant">{hint}</span>
        <div className="flex-1" />
        {canEdit && (
          <>
            <KvScreenshotImport
              players={inWar}
              marks={marks}
              buttonClassName={TOOL_BUTTON}
              onApply={async (updates, stats, message) => {
                onUpdate(updates);
                onMessage(message);
                if (stats && !(await onSaveStats(stats.stage, stats.rows))) {
                  onMessage(`${message}. Статистику сохранить не удалось`);
                }
              }}
            />
            <button type="button" onClick={markAllIn} className={TOOL_BUTTON}>
              Все из состава были
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={onDelete}
              className={button("danger", "small")}
            >
              Удалить КВ
            </button>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label="Поиск по нику"
          value={search}
          onChange={setSearch}
          className="medium:max-w-60"
        />
        <select
          value={status}
          aria-label="Показать"
          onChange={(event) => setStatus(event.target.value as StatusFilter)}
          className={FILTER_FIELD}
        >
          {STATUS_FILTERS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={sort}
          aria-label="Сортировка"
          onChange={(event) => setSort(event.target.value as Sort)}
          className={FILTER_FIELD}
        >
          {SORTS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {isFiltered && (
          <span className="text-body-medium text-on-surface-variant">
            показано {visible.length} из {inWar.length}
          </span>
        )}
      </div>

      {visible.length === 0 && (
        <div className="rounded-md bg-surface-container-low p-8 text-center text-body-medium text-on-surface-variant">
          Никого не нашли
        </div>
      )}

      {isMobile ? (
        groups.map(({ key, label, players: group, showSquad }) => {
          const groupCame = cameIn(group);
          return (
            <div key={key} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2.5 px-0.5 pt-1">
                <span className="text-title-medium">{label}</span>
                <span className="text-body-small text-on-surface-variant">
                  пришли {groupCame} из {group.length}
                </span>
              </div>
              {group.map((player) => (
                <MobileRow
                  key={player.uuid}
                  player={player}
                  battle={battle[player.uuid]}
                  squad={showSquad ? marks[player.uuid].plan : undefined}
                  mark={marks[player.uuid]}
                  isMe={player.name === me}
                  isFocused={focusUuid === player.uuid}
                  canEdit={canEdit}
                  onChange={(mark) => onUpdate({ [player.uuid]: mark })}
                />
              ))}
            </div>
          );
        })
      ) : (
        <div className="overflow-x-auto rounded-md bg-surface-container-low">
          <div className="min-w-190">
            <div
              className={`grid h-12 items-center bg-surface-container text-label-medium text-on-surface-variant ${GRID}`}
            >
              <span className="px-4">Игрок</span>
              {STAGES.map((stage) => (
                <span
                  key={stage}
                  className="flex items-baseline justify-center gap-1.5 whitespace-nowrap"
                >
                  Этап {stage + 1}
                  <span
                    title="Были на этапе"
                    className="font-mono text-on-surface"
                  >
                    {wasAtStage[stage]}
                  </span>
                </span>
              ))}
              <span />
            </div>
            {groups.map(({ key, label, players: group, showSquad }) => {
              const groupCame = cameIn(group);
              return (
                <div key={key}>
                  <div className="flex h-10 items-center justify-between gap-3 border-t border-solid border-outline-variant/50 bg-surface-container px-4">
                    <span className="text-title-small">{label}</span>
                    <span className="text-body-small text-on-surface-variant">
                      пришли {groupCame} из {group.length}
                    </span>
                  </div>
                  {group.map((player) => (
                    <DesktopRow
                      key={player.uuid}
                      player={player}
                      battle={battle[player.uuid]}
                      squad={showSquad ? marks[player.uuid].plan : undefined}
                      mark={marks[player.uuid]}
                      isMe={player.name === me}
                      isFocused={focusUuid === player.uuid}
                      canEdit={canEdit}
                      onChange={(mark) => onUpdate({ [player.uuid]: mark })}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
