"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { StatCard, StatGrid } from "@/components/StatCard";
import type { KvMark, KvStats, KvWar } from "@/lib/kv/kv";
import {
  buildReport,
  killDeathRatio,
  monthOf,
  periodLabel,
  reportCsv,
  shiftDate,
  shiftMonth,
  weekStart,
  type ReportPeriod,
  type ReportPlayer,
  type ReportRow,
} from "@/lib/kv/report";
import { playerPath } from "@/lib/members/members";
import { pluralRu } from "@/lib/plural";

type Kind = ReportPeriod["kind"];
type SortKey =
  | "name"
  | "wars"
  | "attendance"
  | "noReason"
  | "withReason"
  | "left"
  | "kills"
  | "deaths"
  | "assists"
  | "kd"
  | "score";

const KINDS: { id: Kind; label: string }[] = [
  { id: "week", label: "Неделя" },
  { id: "month", label: "Месяц" },
  { id: "all", label: "Всё время" },
];
const COLUMNS: { key: SortKey; label: string; title: string }[] = [
  { key: "wars", label: "КВ", title: "Сколько КВ игрок был в составе" },
  {
    key: "attendance",
    label: "Явка",
    title: "Доля этапов обязательных КВ, на которых игрок был",
  },
  { key: "noReason", label: "Без прич.", title: "Не пришёл без причины" },
  { key: "withReason", label: "По прич.", title: "Не пришёл по причине" },
  { key: "left", label: "Выходил", title: "Сколько этапов вышел раньше" },
  { key: "kills", label: "У", title: "Убийства по скриншотам" },
  { key: "deaths", label: "С", title: "Смерти по скриншотам" },
  { key: "assists", label: "П", title: "Помощь по скриншотам" },
  { key: "kd", label: "K/D", title: "Убийства к смертям" },
  { key: "score", label: "Счёт", title: "Сумма счёта по скриншотам" },
];
const LOW_ATTENDANCE = 50;
const numbers = new Intl.NumberFormat("ru-RU");
const ratio = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const sortValue = (row: ReportRow, key: SortKey) =>
  key === "name"
    ? row.name.toLowerCase()
    : key === "kd"
      ? (killDeathRatio(row) ?? -1)
      : key === "attendance"
        ? (row.attendance ?? -1)
        : row[key];

export function KvReport({
  wars,
  marks,
  stats,
  players,
  me,
  today,
  initialWeek,
}: {
  wars: KvWar[];
  marks: Record<string, Record<string, KvMark>>;
  stats: KvStats;
  players: ReportPlayer[];
  me: string;
  today: string;
  initialWeek?: string;
}) {
  const latestWar = wars.findLast(({ date }) => date <= today)?.date;
  const [kind, setKind] = useState<Kind>("week");
  const [week, setWeek] = useState(
    weekStart(initialWeek ?? latestWar ?? today),
  );
  const [month, setMonth] = useState(monthOf(latestWar ?? today));
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "score",
    dir: -1,
  });

  const period: ReportPeriod =
    kind === "week"
      ? { kind, start: week }
      : kind === "month"
        ? { kind, month }
        : { kind };

  // The address keeps the week, so a report can be shared with a link.
  useEffect(() => {
    const url = kind === "week" ? `?week=${week}` : window.location.pathname;
    window.history.replaceState(null, "", url);
  }, [kind, week]);

  const report = useMemo(
    () => buildReport(period, wars, marks, stats, players),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, week, month, wars, marks, stats, players],
  );
  const rows = useMemo(
    () =>
      [...report.rows].sort((a, b) => {
        const x = sortValue(a, sort.key);
        const y = sortValue(b, sort.key);
        const order = x < y ? -1 : x > y ? 1 : 0;
        return order * sort.dir || a.name.localeCompare(b.name, "ru");
      }),
    [report, sort],
  );
  const weeksWithWars = [...new Set(wars.map(({ date }) => weekStart(date)))]
    .sort()
    .reverse();

  function download() {
    const blob = new Blob([reportCsv(rows)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kv-report-${kind === "week" ? week : kind === "month" ? month : "all"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const { summary } = report;
  const segment = (isOn: boolean) =>
    `h-8 cursor-pointer whitespace-nowrap rounded-[5px] border-0 px-3 text-[13px] font-medium ${
      isOn
        ? "bg-surface text-ink shadow-[0_1px_2px_rgba(23,25,30,0.14)]"
        : "bg-transparent text-ink-soft"
    }`;
  const navButton =
    "h-8 w-8.5 cursor-pointer rounded-md border border-solid border-edge-217 bg-surface p-0 text-sm text-ink-soft hover:bg-hover";
  const headerButton =
    "flex h-11 w-full cursor-pointer items-center justify-end gap-1 border-0 bg-transparent px-3 text-[11px] font-semibold tracking-[0.08em] whitespace-nowrap text-ink-soft uppercase";
  const arrow = (key: SortKey) =>
    sort.key === key ? (sort.dir > 0 ? "↑" : "↓") : "";
  const toggleSort = (key: SortKey) =>
    setSort((current) => ({
      key,
      dir:
        current.key === key
          ? current.dir === 1
            ? -1
            : 1
          : key === "name"
            ? 1
            : -1,
    }));
  const hasStats = rows.some(({ stagesWithStats }) => stagesWithStats > 0);
  const columns = `minmax(150px,1.4fr) repeat(${COLUMNS.length}, minmax(84px, 0.6fr))`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-solid border-line pb-4">
        <div className="min-w-0">
          <Link
            href="/kv"
            className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase no-underline hover:text-ink"
          >
            ← Активность на КВ
          </Link>
          <h1 className="mt-1 text-[clamp(22px,3vw,28px)] leading-[1.15] font-semibold tracking-[-0.01em]">
            Отчёт по КВ
          </h1>
          <div
            data-report-period
            className="mt-1.5 text-[13.5px] text-ink-soft"
          >
            {periodLabel(period)}
          </div>
        </div>
        <button
          type="button"
          disabled={rows.length === 0}
          onClick={download}
          className="h-8 cursor-pointer rounded-md border border-solid border-edge-217 bg-surface px-3 text-[13px] font-medium hover:bg-hover disabled:cursor-default disabled:opacity-45"
        >
          Скачать CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-0.5 rounded-[7px] bg-track p-0.75">
          {KINDS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={kind === id}
              onClick={() => setKind(id)}
              className={segment(kind === id)}
            >
              {label}
            </button>
          ))}
        </div>
        {kind === "week" && (
          <>
            <button
              type="button"
              title="Предыдущая неделя"
              onClick={() => setWeek(shiftDate(week, -7))}
              className={navButton}
            >
              ←
            </button>
            <button
              type="button"
              title="Следующая неделя"
              onClick={() => setWeek(shiftDate(week, 7))}
              className={navButton}
            >
              →
            </button>
            <select
              value={weeksWithWars.includes(week) ? week : ""}
              aria-label="Неделя"
              onChange={(event) => {
                if (event.target.value) setWeek(event.target.value);
              }}
              className="h-8 rounded-md border border-solid border-edge-217 bg-surface px-2 text-[13px] text-ink"
            >
              <option value="">Недели с КВ…</option>
              {weeksWithWars.map((start) => (
                <option key={start} value={start}>
                  {periodLabel({ kind: "week", start })}
                </option>
              ))}
            </select>
            {week !== weekStart(today) && (
              <button
                type="button"
                onClick={() => setWeek(weekStart(today))}
                className="h-8 cursor-pointer rounded-md border-0 bg-transparent px-2 text-[13px] text-muted hover:text-ink"
              >
                Эта неделя
              </button>
            )}
          </>
        )}
        {kind === "month" && (
          <>
            <button
              type="button"
              title="Предыдущий месяц"
              onClick={() => setMonth(shiftMonth(month, -1))}
              className={navButton}
            >
              ←
            </button>
            <button
              type="button"
              title="Следующий месяц"
              onClick={() => setMonth(shiftMonth(month, 1))}
              className={navButton}
            >
              →
            </button>
          </>
        )}
      </div>

      <StatGrid>
        <StatCard
          label="КВ за период"
          value={String(summary.warCount)}
          hint={`обязательных ${summary.mandatoryCount}`}
        />
        <StatCard
          label="Средняя явка"
          value={
            summary.averageAttendance === null
              ? "—"
              : `${summary.averageAttendance}%`
          }
          hint="по обязательным КВ"
        />
        <StatCard
          label="Лучший счёт"
          value={summary.topScore?.name ?? "—"}
          hint={
            summary.topScore
              ? numbers.format(summary.topScore.score)
              : "нет статистики"
          }
        />
        <StatCard
          label="Больше всего убийств"
          value={summary.topKills?.name ?? "—"}
          hint={
            summary.topKills
              ? `${summary.topKills.kills} ${pluralRu(summary.topKills.kills, ["убийство", "убийства", "убийств"])}`
              : "нет статистики"
          }
        />
        <StatCard
          label="Чаще без причины"
          value={summary.mostNoReason?.name ?? "—"}
          hint={
            summary.mostNoReason
              ? `${summary.mostNoReason.noReason} ${pluralRu(summary.mostNoReason.noReason, ["раз", "раза", "раз"])}`
              : "никто не пропускал"
          }
        />
      </StatGrid>

      {rows.length === 0 ? (
        <div className="rounded-md border border-solid border-line bg-surface p-10 text-center text-sm text-muted">
          За этот период КВ не было.
          {kind === "week" && weeksWithWars.length > 0 && (
            <>
              {" "}
              <button
                type="button"
                onClick={() => setWeek(weeksWithWars[0])}
                className="cursor-pointer border-0 bg-transparent p-0 text-sm text-ink underline"
              >
                Открыть последнюю неделю с КВ
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-solid border-line bg-surface">
          <div className="min-w-250">
            <div
              className="grid border-b border-solid border-line bg-head"
              style={{ gridTemplateColumns: columns }}
            >
              <button
                type="button"
                onClick={() => toggleSort("name")}
                className={`${headerButton} sticky left-0 z-2 justify-start bg-head px-4`}
              >
                Игрок<span className="text-ink">{arrow("name")}</span>
              </button>
              {COLUMNS.map(({ key, label, title }) => (
                <button
                  key={key}
                  type="button"
                  title={title}
                  data-sort={key}
                  onClick={() => toggleSort(key)}
                  className={headerButton}
                >
                  {label}
                  <span className="text-ink">{arrow(key)}</span>
                </button>
              ))}
            </div>
            {rows.map((row) => {
              const kd = killDeathRatio(row);
              const isMe = row.name === me;
              const cell =
                "font-jetbrains-mono flex items-center justify-end px-3 text-[13px]";
              return (
                <div
                  key={row.uuid}
                  data-report-row={row.name}
                  className={`grid min-h-10 border-t border-solid border-line-240 ${isMe ? "bg-tone-lime-975" : "bg-surface"}`}
                  style={{ gridTemplateColumns: columns }}
                >
                  <div className="sticky left-0 z-1 flex min-w-0 items-center bg-inherit px-4">
                    <Link
                      href={playerPath(row.name)}
                      className={`min-w-0 truncate text-sm text-ink no-underline ${isMe ? "font-bold" : "font-semibold"}`}
                    >
                      {row.name}
                    </Link>
                  </div>
                  <div className={cell}>{row.wars}</div>
                  <div
                    className={`${cell} font-semibold ${row.attendance !== null && row.attendance < LOW_ATTENDANCE ? "text-tone-red-52" : ""}`}
                  >
                    {row.attendance === null ? "—" : `${row.attendance}%`}
                  </div>
                  <div
                    className={`${cell} ${row.noReason ? "font-semibold text-tone-red-52" : "text-dim-179"}`}
                  >
                    {row.noReason}
                  </div>
                  <div
                    className={`${cell} ${row.withReason ? "" : "text-dim-179"}`}
                  >
                    {row.withReason}
                  </div>
                  <div className={`${cell} ${row.left ? "" : "text-dim-179"}`}>
                    {row.left}
                  </div>
                  {row.stagesWithStats ? (
                    <>
                      <div className={cell}>{row.kills}</div>
                      <div className={cell}>{row.deaths}</div>
                      <div className={cell}>{row.assists}</div>
                      <div className={cell}>
                        {kd === null ? "—" : ratio.format(kd)}
                      </div>
                      <div className={`${cell} font-semibold`}>
                        {numbers.format(row.score)}
                      </div>
                    </>
                  ) : (
                    <div
                      className={`${cell} col-span-5 justify-center text-dim-179`}
                    >
                      нет статистики
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="text-[12.5px] leading-[1.5] text-muted">
        Явка и пропуски считаются только по обязательным КВ. Убийства, смерти,
        помощь и счёт берутся из скриншотов этапов
        {hasStats ? "" : " — за этот период их пока нет"}.
      </div>
    </>
  );
}
