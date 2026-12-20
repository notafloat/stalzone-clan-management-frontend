import {
  summarize,
  weekdayOf,
  type KvMark,
  type KvStats,
  type KvWar,
} from "./kv";

export type ReportPeriod =
  | { kind: "week"; start: string }
  | { kind: "month"; month: string }
  | { kind: "all" };

export type ReportPlayer = { uuid: string; name: string };

export type ReportRow = {
  uuid: string;
  name: string;
  wars: number;
  /** Share of the stages of mandatory wars the player was at, or null without any. */
  attendance: number | null;
  noReason: number;
  withReason: number;
  left: number;
  stagesWithStats: number;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
};

/** In percent. Less than that stands out. */
export const LOW_ATTENDANCE = 50;

const STAGE_COUNT = 3;

const MONTHS = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];
const MONTH_NAMES = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

export function shiftDate(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** The Monday of the week that `date` falls in. */
export const weekStart = (date: string) => shiftDate(date, -weekdayOf(date));

export const monthOf = (date: string) => date.slice(0, 7);

export function shiftMonth(month: string, by: number) {
  const [year, number] = month.split("-").map(Number);
  const day = new Date(Date.UTC(year, number - 1 + by, 1));
  return day.toISOString().slice(0, 7);
}

export function periodRange(period: ReportPeriod) {
  if (period.kind === "week") {
    return { from: period.start, to: shiftDate(period.start, 6) };
  }
  if (period.kind === "month") {
    return {
      from: `${period.month}-01`,
      to: shiftDate(`${shiftMonth(period.month, 1)}-01`, -1),
    };
  }
  return { from: "0000-01-01", to: "9999-12-31" };
}

const dayAndMonth = (date: string) =>
  `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

/** «23 – 29 ноября», or «30 ноября – 6 декабря» across months. */
export function periodLabel(period: ReportPeriod) {
  if (period.kind === "all") return "Всё время";
  if (period.kind === "month") {
    const [year, month] = period.month.split("-");
    return `${MONTH_NAMES[Number(month) - 1]} ${year}`;
  }
  const { from, to } = periodRange(period);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  const start = sameMonth
    ? String(Number(from.slice(8, 10)))
    : dayAndMonth(from);
  return `${start} – ${dayAndMonth(to)} ${to.slice(0, 4)}`;
}

export function buildReport(
  period: ReportPeriod,
  allWars: KvWar[],
  marks: Record<string, Record<string, KvMark>>,
  stats: KvStats,
  players: ReportPlayer[],
) {
  const { from, to } = periodRange(period);
  const wars = allWars.filter(({ date }) => date >= from && date <= to);

  const rows: ReportRow[] = players.map(({ uuid, name }) => {
    const row: ReportRow = {
      uuid,
      name,
      wars: 0,
      attendance: null,
      noReason: 0,
      withReason: 0,
      left: 0,
      stagesWithStats: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      score: 0,
    };
    let counted = 0;
    let present = 0;
    for (const war of wars) {
      const mark = marks[war.date]?.[uuid];
      if (!mark) continue;
      row.wars++;
      const { kind } = summarize(mark);
      if (war.mandatory) {
        if (kind === "reason" || kind === "no") {
          counted += STAGE_COUNT;
          if (kind === "no") row.noReason++;
          else row.withReason++;
        } else {
          for (const stage of mark.stages) {
            if (!stage) continue;
            counted++;
            if (stage !== "off") present++;
          }
        }
      }
      if (!mark.absence) {
        row.left += mark.stages.filter((stage) => stage === "left").length;
      }
      for (const stageStats of Object.values(stats[war.date]?.[uuid] ?? {})) {
        if (!stageStats) continue;
        row.stagesWithStats++;
        row.kills += stageStats.kills;
        row.deaths += stageStats.deaths;
        row.assists += stageStats.assists;
        row.score += stageStats.score;
      }
    }
    row.attendance = counted ? Math.round((present / counted) * 100) : null;
    return row;
  });

  const withAttendance = rows.filter(({ attendance }) => attendance !== null);
  const totals = rows.reduce(
    (sum, row) => ({
      kills: sum.kills + row.kills,
      deaths: sum.deaths + row.deaths,
      score: sum.score + row.score,
    }),
    { kills: 0, deaths: 0, score: 0 },
  );
  const leader = (pick: (row: ReportRow) => number) =>
    rows.reduce<ReportRow | null>(
      (best, row) =>
        pick(row) > 0 && (!best || pick(row) > pick(best)) ? row : best,
      null,
    );

  return {
    wars,
    rows: rows.filter(({ wars: count }) => count > 0),
    summary: {
      warCount: wars.length,
      mandatoryCount: wars.filter(({ mandatory }) => mandatory).length,
      averageAttendance: withAttendance.length
        ? Math.round(
            withAttendance.reduce(
              (sum, row) => sum + (row.attendance ?? 0),
              0,
            ) / withAttendance.length,
          )
        : null,
      totals,
      topScore: leader(({ score }) => score),
      topKills: leader(({ kills }) => kills),
      mostNoReason: leader(({ noReason }) => noReason),
    },
  };
}

export const killDeathRatio = ({ kills, deaths }: ReportRow) =>
  kills + deaths === 0 ? null : kills / Math.max(deaths, 1);

const csvCell = (value: string | number | null) => {
  const text = value === null ? "" : String(value);
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Semicolons and a byte order mark, so Excel opens it with Russian text intact. */
export function reportCsv(rows: ReportRow[]) {
  const header = [
    "Игрок",
    "КВ",
    "Явка, %",
    "Без причины",
    "По причине",
    "Выходил",
    "Убийства",
    "Смерти",
    "Помощь",
    "K/D",
    "Счёт",
    "Этапов со статистикой",
  ];
  const lines = rows.map((row) => {
    const ratio = killDeathRatio(row);
    return [
      row.name,
      row.wars,
      row.attendance,
      row.noReason,
      row.withReason,
      row.left,
      row.kills,
      row.deaths,
      row.assists,
      ratio === null ? null : ratio.toFixed(2).replace(".", ","),
      row.score,
      row.stagesWithStats,
    ]
      .map(csvCell)
      .join(";");
  });
  return `﻿${[header.join(";"), ...lines].join("\r\n")}`;
}
