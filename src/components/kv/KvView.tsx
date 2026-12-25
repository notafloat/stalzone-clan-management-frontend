"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  confirmKvWar,
  createKvWar,
  deleteKvWar,
  saveKvMarks,
  saveKvStats,
} from "@/app/kv/actions";
import { Icon } from "@/components/ui/Icon";
import { ADD, CHEVRON_RIGHT } from "@/components/ui/icons";
import { ModalSheet, SheetHeader } from "@/components/ui/ModalSheet";
import { PageHeader } from "@/components/ui/PageHeader";
import { SaveState } from "@/components/ui/SaveState";
import { SearchField } from "@/components/ui/SearchField";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import { SortArrow } from "@/components/ui/SortArrow";
import { button, TEXT_FIELD } from "@/components/ui/styles";
import {
  ABSENCE_MARK_STYLES,
  shortDate,
  STAGE_STYLES,
  summarize,
  WEEKDAYS_SHORT,
  weekdayDate,
  weekdayOf,
  type KvMark,
  type KvStats,
  type KvWar,
} from "@/lib/kv/kv";
import type { BattleStats } from "@/lib/kv/match-names";
import { LOW_ATTENDANCE } from "@/lib/kv/report";
import type { KvPlayer } from "@/lib/kv/store";
import { playerPath } from "@/lib/members/members";
import { pluralRu } from "@/lib/plural";
import type { KvRules } from "@/lib/settings/settings";
import { useIsMobile } from "@/lib/use-is-mobile";
import { useSaveQueue } from "@/lib/use-save-queue";
import { KvWarDetail } from "./KvWarDetail";

const LAST_WARS = 4;
const BAD_NO_REASON_COUNT = 2;
const MID_ATTENDANCE = 75;
/** A link in the line under the page's title. */
const HEADER_LINK =
  "text-label-large text-primary no-underline hover:underline";
const TOOL_BUTTON = button("outlined", "small");

export type MarkUpdates = Record<string, KvMark>;
type AllMarks = Record<string, MarkUpdates>;
type SortKey = "idx" | "name" | "pct" | "no";

function MarkCell({
  mark,
  isMandatory,
}: {
  mark?: KvMark;
  isMandatory: boolean;
}) {
  if (!mark) return <div className="flex h-5.5 w-10" />;
  const { kind, marked } = summarize(mark);

  if (kind === "reason" || kind === "no") {
    if (!isMandatory) return <div className="flex h-5.5 w-10" />;
    const style = ABSENCE_MARK_STYLES[kind];
    return (
      <div className="flex h-5.5 w-10">
        <span
          className="grid flex-1 place-items-center rounded-sm font-mono text-label-medium"
          style={{ backgroundColor: style.soft, color: style.text }}
        >
          {kind === "reason" ? "П" : "✕"}
        </span>
      </div>
    );
  }
  if (marked === 0) {
    return (
      <div className="flex h-5.5 w-10">
        <span className="flex-1 rounded-sm border border-dashed border-outline bg-surface-container-low" />
      </div>
    );
  }
  return (
    <div className="flex h-5.5 w-10 gap-0.5" data-stage-strip>
      {mark.stages.map((stage, i) =>
        stage ? (
          <span
            key={i}
            className="flex-1 rounded-xs"
            style={{ backgroundColor: STAGE_STYLES[stage].solid }}
          />
        ) : (
          <span
            key={i}
            className="flex-1 rounded-xs border border-dashed border-outline bg-surface-container-low"
          />
        ),
      )}
    </div>
  );
}

function describe(mark: KvMark | undefined, isMandatory: boolean) {
  if (!mark) return "ещё не в клане";
  const { kind, played, left, marked } = summarize(mark);
  if ((kind === "reason" || kind === "no") && !isMandatory) {
    return "Не был · КВ по желанию";
  }
  if (kind === "reason") {
    return `Не пришёл · ${mark.reason || "причина не указана"}`;
  }
  if (kind === "no") return "Не пришёл без причины";
  if (kind === "came") {
    const leftText = left ? ` · вышел${mark.why ? `: ${mark.why}` : ""}` : "";
    return `Был на ${played} из 3 этапов${leftText}`;
  }
  if (marked) return `Отмечено ${marked} из 3 этапов`;
  return mark.plan
    ? `В составе: ${mark.plan} · явка не отмечена`
    : "Не отмечен";
}

export function KvView({
  wars: initialWars,
  marks: initialMarks,
  stats: initialStats,
  players,
  rules,
  planOrder,
  me,
  canEdit,
  canEditRules,
  today,
  initialWar,
}: {
  wars: KvWar[];
  marks: AllMarks;
  stats: KvStats;
  players: KvPlayer[];
  rules: KvRules;
  planOrder: string[];
  me: string;
  canEdit: boolean;
  /** Which days are mandatory. */
  canEditRules: boolean;
  today: string;
  initialWar?: string;
}) {
  const [marks, setMarks] = useState(initialMarks);
  const [battle, setBattle] = useState(initialStats);
  const [wars, setWars] = useState(initialWars);
  const [openWar, setOpenWar] = useState(
    initialWars.some(({ date }) => date === initialWar)
      ? initialWar
      : undefined,
  );
  const [focusUuid, setFocusUuid] = useState<string>();
  const [lastFour, setLastFour] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "idx",
    dir: 1,
  });
  const [sheetUuid, setSheetUuid] = useState<string>();
  const [newDate, setNewDate] = useState(today);
  const [message, setMessage] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const isMobile = useIsMobile();
  const router = useRouter();

  const saveBatch = useCallback(
    ({ date, updates }: { date: string; updates: MarkUpdates }) =>
      saveKvMarks(date, updates),
    [],
  );
  const combineBatches = useCallback(
    (
      older: { date: string; updates: MarkUpdates },
      newer: { date: string; updates: MarkUpdates },
    ) =>
      older.date === newer.date
        ? {
            date: newer.date,
            updates: { ...older.updates, ...newer.updates },
          }
        : newer,
    [],
  );
  const { enqueue, whenIdle, status } = useSaveQueue(saveBatch, combineBatches);

  const isMandatory = useCallback(
    (date: string) => wars.some((war) => war.date === date && war.mandatory),
    [wars],
  );

  function updateMarks(date: string, updates: MarkUpdates) {
    setMarks((current) => ({
      ...current,
      [date]: { ...current[date], ...updates },
    }));
    enqueue({ date, updates });
  }

  async function saveStageStats(
    date: string,
    stage: number,
    rows: Record<string, BattleStats>,
  ) {
    const ok = await saveKvStats(date, stage, rows).catch(() => false);
    if (ok) {
      setBattle((current) => {
        const war = { ...current[date] };
        for (const [uuid, stats] of Object.entries(rows)) {
          war[uuid] = { ...war[uuid], [stage]: stats };
        }
        return { ...current, [date]: war };
      });
    }
    return ok;
  }

  async function confirm(date: string) {
    setIsBusy(true);
    const result =
      (await whenIdle()) && (await confirmKvWar(date).catch(() => null));
    setIsBusy(false);
    if (!result) {
      setMessage("Не удалось подтвердить явку. Обновите страницу");
      return;
    }
    const { marks: confirmed, filled } = result;
    const came = Object.values(confirmed).filter(
      (mark) => summarize(mark).kind === "came",
    ).length;
    setMarks((current) => ({ ...current, [date]: confirmed }));
    setWars((current) =>
      current.map((war) =>
        war.date === date ? { ...war, confirmed: true } : war,
      ),
    );
    setMessage(
      `Явка за ${shortDate(date)} подтверждена · пришли ${came}${filled ? ` · «Не был» без отметки: ${filled}` : ""}`,
    );
  }

  async function addWar() {
    setIsBusy(true);
    const result = await createKvWar(newDate).catch(() => "failed");
    setIsBusy(false);
    if (result === "created") {
      router.push(`/kv?war=${newDate}`);
      router.refresh();
      return;
    }
    setMessage(
      result === "exists" ? "На эту дату КВ уже есть" : "Не удалось создать КВ",
    );
  }

  async function removeWar(date: string) {
    if (!window.confirm(`Удалить КВ ${shortDate(date)} со всеми отметками?`)) {
      return;
    }
    setIsBusy(true);
    const ok = (await whenIdle()) && (await deleteKvWar(date));
    setIsBusy(false);
    if (ok) {
      router.push("/kv");
      router.refresh();
    } else {
      setMessage("Не удалось удалить КВ");
    }
  }

  const visibleWars = useMemo(
    () => (lastFour ? wars.slice(-LAST_WARS) : wars),
    [wars, lastFour],
  );

  const stats = useMemo(
    () =>
      players.map((player, idx) => {
        let total = 0;
        let played = 0;
        let noReason = 0;
        for (const { date } of visibleWars) {
          const mark = marks[date]?.[player.uuid];
          if (!mark || !isMandatory(date)) continue;
          const { kind } = summarize(mark);
          if (kind === "reason" || kind === "no") {
            total += 3;
            if (kind === "no") noReason++;
          } else {
            for (const stage of mark.stages) {
              if (!stage) continue;
              total++;
              if (stage !== "off") played++;
            }
          }
        }
        return {
          player,
          idx,
          total,
          played,
          noReason,
          pct: total ? Math.round((played / total) * 100) : null,
        };
      }),
    [players, visibleWars, marks, isMandatory],
  );

  const rows = useMemo(() => {
    const search = query.trim().toLowerCase();
    const value = (row: (typeof stats)[number]) =>
      sort.key === "name"
        ? row.player.name.toLowerCase()
        : sort.key === "pct"
          ? (row.pct ?? (sort.dir > 0 ? 101 : -1))
          : sort.key === "no"
            ? row.noReason
            : row.idx;
    return stats
      .filter(
        ({ player }) => !search || player.name.toLowerCase().includes(search),
      )
      .sort((a, b) => {
        const x = value(a);
        const y = value(b);
        const order = x < y ? -1 : x > y ? 1 : 0;
        return order ? order * sort.dir : a.idx - b.idx;
      });
  }, [stats, query, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((current) => ({
      key,
      dir:
        current.key === key
          ? current.dir === 1
            ? -1
            : 1
          : key === "no"
            ? -1
            : 1,
    }));
  const arrow = (key: SortKey) =>
    sort.key === key && <SortArrow isAscending={sort.dir > 0} />;

  const notice = message && (
    <div className="rounded-md bg-surface-container-high px-4 py-3 text-body-medium">
      {message}
    </div>
  );

  if (openWar) {
    return (
      <>
        {notice}
        <KvWarDetail
          date={openWar}
          wars={wars}
          marks={marks[openWar] ?? {}}
          battle={battle[openWar] ?? {}}
          players={players}
          planOrder={planOrder}
          me={me}
          canEdit={canEdit}
          isMandatory={isMandatory(openWar)}
          isConfirmed={
            wars.find(({ date }) => date === openWar)?.confirmed ?? false
          }
          focusUuid={focusUuid}
          isBusy={isBusy}
          isMobile={isMobile}
          onBack={() => {
            setOpenWar(undefined);
            setFocusUuid(undefined);
            setMessage(undefined);
          }}
          onNavigate={(date) => {
            setOpenWar(date);
            setFocusUuid(undefined);
          }}
          onUpdate={(updates) => updateMarks(openWar, updates)}
          onSaveStats={(stage, rows) => saveStageStats(openWar, stage, rows)}
          onConfirm={() => confirm(openWar)}
          onDelete={() => removeWar(openWar)}
          onMessage={setMessage}
        />
        <SaveState status={status} />
      </>
    );
  }

  const open = (date: string, uuid?: string) => {
    setOpenWar(date);
    setFocusUuid(uuid);
    setSheetUuid(undefined);
    setMessage(undefined);
  };

  const lastWar = wars[wars.length - 1];
  const pendingWar = lastWar && !lastWar.confirmed ? lastWar : undefined;
  const pendingMarked = pendingWar
    ? players.filter(({ uuid }) => {
        const mark = marks[pendingWar.date]?.[uuid];
        return mark && summarize(mark).kind !== "unknown";
      }).length
    : 0;
  const pendingTotal = pendingWar
    ? players.filter(({ uuid }) => marks[pendingWar.date]?.[uuid]).length
    : 0;

  let allTotal = 0;
  let allPlayed = 0;
  for (const { total, played } of stats) {
    allTotal += total;
    allPlayed += played;
  }
  const mandatoryLabel =
    rules.mandatory.length === 7
      ? "все дни"
      : rules.mandatory.map((day) => WEEKDAYS_SHORT[day]).join(", ");
  const summaryParts = [
    lastFour
      ? "Последние 4 КВ"
      : wars.length
        ? `${wars.length} КВ с ${shortDate(wars[0].date)}`
        : "КВ пока нет",
    `обязательные: ${mandatoryLabel}`,
    ...(allTotal
      ? [`средняя явка ${Math.round((allPlayed / allTotal) * 100)}%`]
      : []),
  ];

  const count = visibleWars.length;
  const cellWidth = count > 8 ? 54 : 62;
  const columns = `minmax(180px,1.4fr) repeat(${count},${cellWidth}px) 84px 100px`;
  const sheetRow = sheetUuid
    ? stats.find(({ player }) => player.uuid === sheetUuid)
    : undefined;
  const pctColor = (pct: number | null) =>
    pct === null
      ? "var(--md-sys-color-outline)"
      : pct < LOW_ATTENDANCE
        ? "var(--md-sys-color-error)"
        : pct < MID_ATTENDANCE
          ? "var(--md-sys-color-warning)"
          : "var(--md-sys-color-on-surface)";
  const headerButton =
    "flex h-12 cursor-pointer items-center gap-1 border-0 bg-transparent text-label-medium whitespace-nowrap text-on-surface-variant";

  return (
    <>
      <PageHeader
        title="Активность на КВ"
        supporting={
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span>{summaryParts.join(" · ")}</span>
            <Link href="/kv/report" className={HEADER_LINK}>
              Отчёт за неделю
            </Link>
            {canEditRules && (
              <Link href="/admin?tab=kv" className={HEADER_LINK}>
                Настроить дни
              </Link>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedButton
            label="Сколько КВ показать"
            options={[
              { value: false, label: "Все КВ" },
              { value: true, label: "Последние 4" },
            ]}
            value={lastFour}
            onChange={setLastFour}
          />
          {isMobile && (
            <select
              value={sort.key}
              aria-label="Сортировка"
              onChange={(event) => {
                const key = event.target.value as SortKey;
                setSort({ key, dir: key === "no" ? -1 : 1 });
              }}
              className={`${TEXT_FIELD} h-10 px-3`}
            >
              <option value="idx">По порядку</option>
              <option value="pct">Худшая явка</option>
              <option value="no">Больше без причины</option>
              <option value="name">По нику</option>
            </select>
          )}
          <SearchField
            label="Поиск по нику"
            value={query}
            onChange={setQuery}
            className="medium:max-w-60"
          />
        </div>
      </PageHeader>

      {notice}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={newDate}
            aria-label="Дата новой КВ"
            onChange={(event) => setNewDate(event.target.value)}
            className={`${TEXT_FIELD} h-8 px-2.5 font-mono`}
          />
          <button
            type="button"
            disabled={isBusy || !newDate}
            onClick={addWar}
            className={TOOL_BUTTON}
          >
            <Icon path={ADD} size={18} />
            Новая КВ
          </button>
          <span className="text-body-small text-on-surface-variant">
            Отряды и отсутствующие копируются из текущего сбора
          </span>
        </div>
      )}

      {pendingWar && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-warning-container py-2.5 pr-2.5 pl-4 text-on-warning-container">
          <span className="text-body-medium">
            <span className="font-medium">
              КВ {weekdayDate(pendingWar.date)} ждёт отметки
            </span>{" "}
            ·{" "}
            {canEdit
              ? `отмечено ${pendingMarked} из ${pendingTotal}`
              : "явка ещё отмечается"}
          </span>
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => open(pendingWar.date)}
            className={button("filled", "small")}
          >
            {canEdit ? "Отметить явку" : "Открыть"}
          </button>
        </div>
      )}

      {wars.length === 0 ? (
        <div className="rounded-md bg-surface-container-low p-10 text-center text-body-medium text-on-surface-variant">
          КВ пока нет.
          {canEdit && " Добавьте первую кнопкой выше."}
        </div>
      ) : isMobile ? (
        <div className="overflow-hidden rounded-md bg-surface-container-low">
          {rows.map((row) => {
            const isMe = row.player.name === me;
            return (
              <button
                key={row.player.uuid}
                type="button"
                data-player={row.player.name}
                onClick={() => setSheetUuid(row.player.uuid)}
                className="-mt-px flex w-full cursor-pointer flex-col gap-2 border-0 border-t border-solid border-outline-variant/50 state-layer px-3.5 py-3 text-left"
                style={{ backgroundColor: isMe ? "var(--mine)" : undefined }}
              >
                <span className="flex w-full items-center gap-2">
                  <span
                    className={`min-w-0 flex-1 truncate text-body-large ${isMe ? "font-bold" : "font-medium"}`}
                  >
                    {row.player.name}
                  </span>
                  <span
                    className="flex-none font-mono text-label-large"
                    style={{ color: pctColor(row.pct) }}
                  >
                    {row.pct === null ? "—" : `${row.pct}%`}
                  </span>
                </span>
                <span className="flex w-full scrollbar-none gap-0.75 overflow-x-auto">
                  {visibleWars.map(({ date }) => (
                    <span key={date} className="flex-none">
                      <MarkCell
                        mark={marks[date]?.[row.player.uuid]}
                        isMandatory={isMandatory(date)}
                      />
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
          {rows.length === 0 && (
            <div className="p-8 text-center text-body-medium text-on-surface-variant">
              Никого не нашли
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md bg-surface-container-low">
          <div style={{ minWidth: 364 + cellWidth * count }}>
            <div
              className="grid border-b border-solid border-outline-variant bg-surface-container"
              style={{ gridTemplateColumns: columns }}
            >
              <button
                type="button"
                onClick={() => toggleSort("name")}
                className={`${headerButton} sticky left-0 z-2 bg-surface-container px-4 shadow-[1px_0_0_var(--md-sys-color-outline-variant)]`}
              >
                Ник
                {arrow("name")}
              </button>
              {visibleWars.map(({ date }) => {
                const mandatory = isMandatory(date);
                return (
                  <button
                    key={date}
                    type="button"
                    data-war={date}
                    title={`КВ ${weekdayDate(date)}${mandatory ? "" : " · по желанию"}`}
                    onClick={() => open(date)}
                    className={`flex h-12 cursor-pointer flex-col items-center justify-center border-0 border-l border-solid border-outline-variant/50 state-layer p-0 -outline-offset-3 ${mandatory ? "text-on-surface" : "text-outline"}`}
                  >
                    <span className="text-label-small opacity-80">
                      {WEEKDAYS_SHORT[weekdayOf(date)]}
                    </span>
                    <span className="font-mono text-label-medium">
                      {shortDate(date)}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                title="Доля этапов обязательных КВ, на которых игрок был"
                onClick={() => toggleSort("pct")}
                className={`${headerButton} justify-end border-l border-solid border-outline-variant px-3.5`}
              >
                Явка
                {arrow("pct")}
              </button>
              <button
                type="button"
                title="Не пришёл на обязательную КВ без причины"
                onClick={() => toggleSort("no")}
                className={`${headerButton} justify-end px-4`}
              >
                Без прич.
                {arrow("no")}
              </button>
            </div>

            {rows.map((row) => {
              const isMe = row.player.name === me;
              const isBad = row.noReason >= BAD_NO_REASON_COUNT;
              return (
                <div
                  key={row.player.uuid}
                  data-player={row.player.name}
                  className={`grid min-h-10 items-stretch border-t border-solid border-outline-variant/50 text-body-medium ${isMe ? "bg-mine" : "bg-surface-container-low"}`}
                  style={{ gridTemplateColumns: columns }}
                >
                  <div className="sticky left-0 z-1 flex min-w-0 items-center bg-inherit px-4 shadow-[1px_0_0_var(--md-sys-color-outline-variant)]">
                    <Link
                      href={playerPath(row.player.name)}
                      className={`min-w-0 truncate text-on-surface no-underline ${isMe ? "font-bold" : "font-medium"}`}
                    >
                      {row.player.name}
                    </Link>
                  </div>
                  {visibleWars.map(({ date }) => {
                    const mark = marks[date]?.[row.player.uuid];
                    const mandatory = isMandatory(date);
                    return (
                      <div
                        key={date}
                        className="grid place-items-center border-l border-solid border-outline-variant/50"
                        style={{
                          backgroundColor: mandatory
                            ? "transparent"
                            : "var(--md-sys-color-surface-container)",
                        }}
                      >
                        <button
                          type="button"
                          disabled={!mark}
                          title={`${row.player.name} · ${weekdayDate(date)} · ${describe(mark, mandatory)}`}
                          onClick={() => open(date, row.player.uuid)}
                          className="cursor-pointer border-0 bg-transparent p-0 disabled:cursor-default"
                        >
                          <MarkCell mark={mark} isMandatory={mandatory} />
                        </button>
                      </div>
                    );
                  })}
                  <div
                    className="flex items-center justify-end border-l border-solid border-outline-variant/50 px-3.5 font-mono text-label-large"
                    style={{ color: pctColor(row.pct) }}
                  >
                    {row.pct === null ? "—" : `${row.pct}%`}
                  </div>
                  <div className="flex items-center justify-end px-4">
                    <span
                      className={`min-w-7 rounded-xs px-1.75 py-0.5 text-center font-mono text-body-small ${isBad ? "font-medium" : ""}`}
                      style={{
                        backgroundColor: isBad
                          ? ABSENCE_MARK_STYLES.no.soft
                          : "transparent",
                        color: isBad
                          ? ABSENCE_MARK_STYLES.no.text
                          : row.noReason
                            ? "var(--md-sys-color-on-surface-variant)"
                            : "var(--md-sys-color-outline)",
                      }}
                    >
                      {row.noReason}
                    </span>
                  </div>
                </div>
              );
            })}
            {rows.length === 0 && (
              <div className="border-t border-solid border-outline-variant/50 p-10 text-center text-body-medium text-on-surface-variant">
                Никого не нашли
              </div>
            )}

            <div
              className="grid min-h-9 items-stretch border-t border-solid border-outline-variant bg-surface-container text-body-small"
              style={{ gridTemplateColumns: columns }}
            >
              <div className="sticky left-0 z-1 flex items-center bg-surface-container px-4 text-on-surface-variant shadow-[1px_0_0_var(--md-sys-color-outline-variant)]">
                Пришли
              </div>
              {visibleWars.map(({ date }) => {
                const came = players.filter(({ uuid }) => {
                  const mark = marks[date]?.[uuid];
                  return mark && summarize(mark).kind === "came";
                }).length;
                return (
                  <div
                    key={date}
                    className="grid place-items-center border-l border-solid border-outline-variant/50 font-mono text-label-medium"
                    style={{
                      color: came
                        ? "var(--md-sys-color-on-surface)"
                        : "var(--md-sys-color-outline)",
                    }}
                  >
                    {came || "—"}
                  </div>
                );
              })}
              <div className="border-l border-solid border-outline-variant/50" />
              <div />
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-body-small text-on-surface-variant">
        <span>Ячейка — 3 этапа:</span>
        {(["in", "left", "off"] as const).map((stage) => (
          <span key={stage} className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-xs"
              style={{ backgroundColor: STAGE_STYLES[stage].solid }}
            />
            {STAGE_STYLES[stage].label.toLowerCase()}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span
            className="grid h-4 w-5 place-items-center rounded-xs font-mono text-label-small"
            style={{
              backgroundColor: ABSENCE_MARK_STYLES.reason.soft,
              color: ABSENCE_MARK_STYLES.reason.text,
            }}
          >
            П
          </span>
          не пришёл по причине
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="grid h-4 w-5 place-items-center rounded-xs font-mono text-label-small"
            style={{
              backgroundColor: ABSENCE_MARK_STYLES.no.soft,
              color: ABSENCE_MARK_STYLES.no.text,
            }}
          >
            ✕
          </span>
          без причины
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-5 rounded-xs border border-solid border-outline-variant bg-surface-container" />
          КВ по желанию
        </span>
        <span className="flex-1" />
        <span>
          {isMobile
            ? "Нажмите на игрока — все его КВ"
            : canEdit
              ? "Клик по дате — отметить явку"
              : "Клик по дате — подробнее"}
        </span>
      </div>

      {sheetRow && isMobile && (
        <ModalSheet
          label={sheetRow.player.name}
          onClose={() => setSheetUuid(undefined)}
        >
          <SheetHeader onClose={() => setSheetUuid(undefined)}>
            <div className="truncate text-title-large">
              {sheetRow.player.name}
            </div>
            <div className="text-body-medium text-on-surface-variant">
              явка{" "}
              <span className="font-mono">
                {sheetRow.pct === null ? "—" : `${sheetRow.pct}%`}
              </span>{" "}
              · без причины {sheetRow.noReason}{" "}
              {pluralRu(sheetRow.noReason, ["раз", "раза", "раз"])}
            </div>
          </SheetHeader>
          {[...visibleWars].reverse().map(({ date, confirmed }) => {
            const mark = marks[date]?.[sheetRow.player.uuid];
            const mandatory = isMandatory(date);
            return (
              <button
                key={date}
                type="button"
                disabled={!mark}
                onClick={() => open(date, sheetRow.player.uuid)}
                className="flex min-h-14 w-full cursor-pointer items-center gap-3 border-0 border-t border-solid border-outline-variant/50 bg-transparent state-layer px-4 py-1.5 text-left -outline-offset-3 disabled:cursor-default"
              >
                <MarkCell mark={mark} isMandatory={mandatory} />
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-body-small text-on-surface-variant">
                    {weekdayDate(date)}
                    {mandatory ? "" : " · по желанию"}
                    {confirmed ? "" : " · не подтверждена"}
                  </span>
                  <span className="block text-body-medium">
                    {describe(mark, mandatory)}
                  </span>
                </span>
                {mark && (
                  <Icon
                    path={CHEVRON_RIGHT}
                    size={20}
                    className="text-on-surface-variant"
                  />
                )}
              </button>
            );
          })}
          <div className="border-t border-solid border-outline-variant/50 px-4 pt-3 pb-4">
            <div className="mb-3 text-body-small text-on-surface-variant">
              {canEdit
                ? "Нажмите на КВ, чтобы отметить этапы."
                : "Нажмите на КВ, чтобы посмотреть этапы."}
            </div>
            <Link
              href={playerPath(sheetRow.player.name)}
              className={`${button("tonal")} w-full`}
            >
              Профиль игрока
            </Link>
          </div>
        </ModalSheet>
      )}

      <SaveState status={status} />
    </>
  );
}
