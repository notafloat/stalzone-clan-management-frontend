import { Icon } from "@/components/ui/Icon";
import { WARNING } from "@/components/ui/icons";
import { LOW_ATTENDANCE } from "@/lib/kv/report";
import { countActive, type DayStatus } from "@/lib/members/activity";
import {
  ABSENCE_STYLES,
  absenceFlag,
  formatLastLogin,
  type MemberData,
} from "@/lib/members/members";
import type { RosterMember } from "@/lib/members/roster-sort";
import { pluralRu } from "@/lib/plural";
import type { AbsenceRules } from "@/lib/settings/settings";

/** How long ago a player was in the game. The API doesn't tell who is there right now. */
export type Presence = "recent" | "away" | "warn" | "crit";

const TEXT_COLORS: Record<Presence, string> = {
  recent: "text-on-surface",
  away: "text-on-surface-variant",
  warn: "text-warning",
  crit: "text-error",
};

const presenceOf = (member: MemberData, rules: AbsenceRules): Presence =>
  absenceFlag(member, rules) ??
  (member.daysSinceLastLogin === 0 ? "recent" : "away");

/** Told apart by shape as well as by colour. */
export function PresenceIcon({ presence }: { presence: Presence }) {
  return (
    <span className="grid size-4 flex-none place-items-center">
      {presence === "recent" || presence === "away" ? (
        <span
          className={`size-2.5 rounded-full ${
            presence === "recent"
              ? "bg-online"
              : "border-2 border-solid border-offline"
          }`}
        />
      ) : (
        <Icon path={WARNING} size={16} className={TEXT_COLORS[presence]} />
      )}
    </span>
  );
}

/** "3 ч назад" with the sign of the player's status. */
export function LastSeen({
  member,
  rules,
  now,
}: {
  member: MemberData;
  rules: AbsenceRules;
  now: number;
}) {
  const presence = presenceOf(member, rules);
  return (
    <span className={`flex items-center gap-1.5 ${TEXT_COLORS[presence]}`}>
      <PresenceIcon presence={presence} />
      <span className="truncate">{formatLastLogin(member, now)}</span>
      {(presence === "warn" || presence === "crit") && (
        <span className="sr-only">({ABSENCE_STYLES[presence].label})</span>
      )}
    </span>
  );
}

const BAR_STEP = 6;
const STRIP_HEIGHT = 20;

/** Days with a login stand tall, those without are short, and unknown ones are dots. */
const BARS: { statuses: DayStatus[]; top: number; className: string }[] = [
  { statuses: ["on"], top: 3, className: "stroke-primary" },
  { statuses: ["off"], top: 13, className: "stroke-current opacity-30" },
  {
    statuses: ["before", "unknown"],
    top: 17,
    className: "stroke-current opacity-30",
  },
];

/** The last days as bars, and how many of them have a login. */
export function ActivityStrip({ statuses }: { statuses: DayStatus[] }) {
  const { active, known } = countActive(statuses);
  return (
    <span
      title={`Заходил ${active} из ${known} ${pluralRu(known, ["дня", "дней", "дней"])}`}
      className="flex items-center gap-2"
    >
      <svg
        aria-hidden
        width={statuses.length * BAR_STEP}
        height={STRIP_HEIGHT}
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
        className="flex-none"
      >
        {BARS.map(({ statuses: shown, top, className }) => (
          <path
            key={top}
            d={statuses
              .map((status, i) =>
                shown.includes(status)
                  ? `M${(i + 0.5) * BAR_STEP} ${top}V${STRIP_HEIGHT - 3}`
                  : "",
              )
              .join("")}
            className={className}
          />
        ))}
      </svg>
      <span className="font-mono text-body-medium">{active}</span>
    </span>
  );
}

/** The share of the stages of mandatory wars that the player was at. */
export function Attendance({ wars }: { wars: RosterMember["wars"] }) {
  const percent = wars?.attendance ?? null;
  if (!wars || percent === null) {
    return <span className="font-mono text-body-medium text-outline">—</span>;
  }
  const isLow = percent < LOW_ATTENDANCE;
  return (
    <span
      title={warsSummary(wars)}
      className="flex max-w-40 items-center gap-2"
    >
      <span
        className={`w-10 flex-none font-mono text-body-medium ${isLow ? "text-error" : ""}`}
      >
        {percent}%
      </span>
      <span className="h-1 min-w-8 flex-1 overflow-hidden rounded-full bg-current/15">
        <span
          className={`block h-full rounded-full ${isLow ? "bg-error" : "bg-primary"}`}
          style={{ width: `${percent}%` }}
        />
      </span>
    </span>
  );
}

/** "5 КВ, 2 без причины" */
export const warsSummary = ({
  wars,
  noReason,
}: NonNullable<RosterMember["wars"]>) =>
  [`${wars} КВ`, noReason > 0 && `${noReason} без причины`]
    .filter(Boolean)
    .join(", ");
