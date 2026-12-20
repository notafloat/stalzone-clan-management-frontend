"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { StatCard, StatGrid } from "@/components/StatCard";
import { Icon } from "@/components/ui/Icon";
import {
  ARROW_BACK,
  CHEVRON_LEFT,
  CHEVRON_RIGHT,
  DOWNLOAD,
} from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import { SortArrow } from "@/components/ui/SortArrow";
import { button, ICON_BUTTON, TEXT_FIELD } from "@/components/ui/styles";
import type { KvMark, KvStats, KvWar } from "@/lib/kv/kv";
import {
  buildReport,
  killDeathRatio,
  LOW_ATTENDANCE,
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

const KINDS: { value: Kind; label: string }[] = [
  { value: "week", label: "Неделя" },
  { value: "month", label: "Месяц" },
  { value: "all", label: "Всё время" },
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
  const headerButton =
    "flex h-11 w-full cursor-pointer items-center justify-end gap-1 border-0 bg-transparent px-3 text-label-medium whitespace-nowrap text-on-surface-variant";
  const arrow = (key: SortKey) =>
    sort.key === key && <SortArrow isAscending={sort.dir > 0} />;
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
      <PageHeader title="Отчёт по КВ" supporting={periodLabel(period)}>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/kv"
            className={`${button("text", "small")} max-medium:-ml-3.5`}
          >
            <Icon path={ARROW_BACK} size={18} />
            Активность
          </Link>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={download}
            className={button("outlined", "small")}
          >
            <Icon path={DOWNLOAD} size={18} />
            Скачать CSV
          </button>
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedButton
          label="Период"
          options={KINDS}
          value={kind}
          onChange={setKind}
        />
        {kind === "week" && (
          <>
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                title="Предыдущая неделя"
                aria-label="Предыдущая неделя"
                onClick={() => setWeek(shiftDate(week, -7))}
                className={`${ICON_BUTTON} size-8`}
              >
                <Icon path={CHEVRON_LEFT} size={20} />
              </button>
              <select
                value={weeksWithWars.includes(week) ? week : ""}
                aria-label="Неделя"
                onChange={(event) => {
                  if (event.target.value) setWeek(event.target.value);
                }}
                className={`${TEXT_FIELD} h-8 px-2`}
              >
                <option value="">Недели с КВ…</option>
                {weeksWithWars.map((start) => (
                  <option key={start} value={start}>
                    {periodLabel({ kind: "week", start })}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Следующая неделя"
                aria-label="Следующая неделя"
                onClick={() => setWeek(shiftDate(week, 7))}
                className={`${ICON_BUTTON} size-8`}
              >
                <Icon path={CHEVRON_RIGHT} size={20} />
              </button>
            </div>
            {week !== weekStart(today) && (
              <button
                type="button"
                onClick={() => setWeek(weekStart(today))}
                className={button("text", "small")}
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
              aria-label="Предыдущий месяц"
              onClick={() => setMonth(shiftMonth(month, -1))}
              className={`${ICON_BUTTON} size-8`}
            >
              <Icon path={CHEVRON_LEFT} size={20} />
            </button>
            <button
              type="button"
              title="Следующий месяц"
              aria-label="Следующий месяц"
              onClick={() => setMonth(shiftMonth(month, 1))}
              className={`${ICON_BUTTON} size-8`}
            >
              <Icon path={CHEVRON_RIGHT} size={20} />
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
        <div className="rounded-md bg-surface-container-low p-10 text-center text-body-medium text-on-surface-variant">
          За этот период КВ не было.
          {kind === "week" && weeksWithWars.length > 0 && (
            <>
              {" "}
              <button
                type="button"
                onClick={() => setWeek(weeksWithWars[0])}
                className="cursor-pointer border-0 bg-transparent p-0 text-label-large text-primary"
              >
                Открыть последнюю неделю с КВ
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md bg-surface-container-low">
          <div className="min-w-250">
            <div
              className="grid border-b border-solid border-outline-variant bg-surface-container"
              style={{ gridTemplateColumns: columns }}
            >
              <button
                type="button"
                onClick={() => toggleSort("name")}
                className={`${headerButton} sticky left-0 z-2 justify-start bg-surface-container px-4`}
              >
                Игрок
                {arrow("name")}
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
                  {arrow(key)}
                </button>
              ))}
            </div>
            {rows.map((row) => {
              const kd = killDeathRatio(row);
              const isMe = row.name === me;
              const cell =
                "font-mono flex items-center justify-end px-3 text-body-medium";
              return (
                <div
                  key={row.uuid}
                  data-report-row={row.name}
                  className={`grid min-h-10 border-t border-solid border-outline-variant/50 ${isMe ? "bg-mine" : "bg-surface-container-low"}`}
                  style={{ gridTemplateColumns: columns }}
                >
                  <div className="sticky left-0 z-1 flex min-w-0 items-center bg-inherit px-4">
                    <Link
                      href={playerPath(row.name)}
                      className={`min-w-0 truncate text-body-medium text-on-surface no-underline ${isMe ? "font-bold" : "font-medium"}`}
                    >
                      {row.name}
                    </Link>
                  </div>
                  <div className={cell}>{row.wars}</div>
                  <div
                    className={`${cell} font-medium ${row.attendance !== null && row.attendance < LOW_ATTENDANCE ? "text-error" : ""}`}
                  >
                    {row.attendance === null ? "—" : `${row.attendance}%`}
                  </div>
                  <div
                    className={`${cell} ${row.noReason ? "font-medium text-error" : "text-outline"}`}
                  >
                    {row.noReason}
                  </div>
                  <div
                    className={`${cell} ${row.withReason ? "" : "text-outline"}`}
                  >
                    {row.withReason}
                  </div>
                  <div className={`${cell} ${row.left ? "" : "text-outline"}`}>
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
                      <div className={`${cell} font-medium`}>
                        {numbers.format(row.score)}
                      </div>
                    </>
                  ) : (
                    <div
                      className={`${cell} col-span-5 justify-center text-outline`}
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
      <div className="text-body-small text-on-surface-variant">
        Явка и пропуски считаются только по обязательным КВ. Убийства, смерти,
        помощь и счёт берутся из скриншотов этапов
        {hasStats ? "" : " — за этот период их пока нет"}.
      </div>
    </>
  );
}
