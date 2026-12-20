import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";
import { RankBadge } from "@/components/members/RankBadge";
import {
  ABSENCE_STYLES,
  absenceFlag,
  needsAttention,
  playerPath,
  type MemberData,
} from "@/lib/members/members";
import { DAY_FORMS, pluralRu } from "@/lib/plural";
import type { AbsenceRules } from "@/lib/settings/settings";
import { Panel } from "./Panel";

const VISIBLE_ROWS = 8;

function AttentionRow({
  member,
  rules,
}: {
  member: MemberData;
  rules: AbsenceRules;
}) {
  const { name, daysSinceLastLogin: days, lastLogin } = member;

  return (
    <Link
      href={playerPath(name)}
      className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-solid border-outline-variant/50 state-layer px-4 py-2 text-on-surface no-underline -outline-offset-3"
    >
      <span className="min-w-0">
        <span className="block truncate text-label-large">{name}</span>
        <span className="mt-0.5 block text-body-small text-on-surface-variant">
          {lastLogin ? (
            <>
              последний вход{" "}
              <span className="font-mono">
                <LocalTime value={lastLogin} format="dateTime" />
              </span>
            </>
          ) : (
            "вход неизвестен"
          )}
        </span>
      </span>
      <RankBadge rank={member.rank} />
      <span
        className={`rounded-full px-2 py-1 text-label-medium whitespace-nowrap ${
          days === null
            ? "bg-surface-container-highest text-on-surface-variant"
            : ABSENCE_STYLES[absenceFlag(member, rules) ?? "crit"].className
        }`}
      >
        {days === null ? (
          "нет данных"
        ) : (
          <>
            <span className="font-mono">{days}</span>{" "}
            {pluralRu(days, DAY_FORMS)}
          </>
        )}
      </span>
    </Link>
  );
}

export function AttentionList({
  members,
  rules,
}: {
  members: MemberData[];
  rules: AbsenceRules;
}) {
  const rows = members
    .filter((member) => needsAttention(member, rules))
    .sort((a, b) => (b.daysSinceLastLogin ?? -1) - (a.daysSinceLastLogin ?? -1))
    .slice(0, VISIBLE_ROWS);

  return (
    <Panel
      title="Требуют внимания"
      aside={
        <Link
          href="/members?filter=attention"
          className="text-label-large text-primary no-underline hover:underline"
        >
          В составе
        </Link>
      }
      className="flex-[1_1_420px]"
    >
      <div className="-mt-px">
        {rows.length === 0 && (
          <div className="border-t border-solid border-outline-variant/50 px-4 py-3 text-body-medium text-on-surface-variant">
            Все заходили недавно
          </div>
        )}
        {rows.map((member) => (
          <AttentionRow key={member.name} member={member} rules={rules} />
        ))}
      </div>
    </Panel>
  );
}
