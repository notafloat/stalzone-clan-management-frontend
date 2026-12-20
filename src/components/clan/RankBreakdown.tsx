import Link from "next/link";
import { RankIcon } from "@/components/members/RankBadge";
import { CLAN_RANKS, type MemberData } from "@/lib/members/members";
import { Panel, PanelAsideText } from "./Panel";

export function RankBreakdown({ members }: { members: MemberData[] }) {
  return (
    <Panel
      title="Звания"
      aside={<PanelAsideText>{members.length}</PanelAsideText>}
      className="flex-[1_1_320px]"
    >
      <div className="-mt-px">
        {CLAN_RANKS.map(({ id, label, color }) => {
          const count = members.filter(({ rank }) => rank === id).length;
          const share = members.length ? (count / members.length) * 100 : 0;
          return (
            <Link
              key={id}
              href={`/members?rank=${id}`}
              title={`${label}: открыть в составе`}
              className={`grid h-11 grid-cols-[120px_minmax(0,1fr)_32px] items-center gap-3 border-t border-solid border-outline-variant/50 state-layer px-4 no-underline -outline-offset-3 ${count > 0 ? "text-on-surface" : "text-outline"}`}
            >
              <span className="flex items-center gap-2 text-body-medium">
                <RankIcon rank={id} />
                {label}
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${share}%`, backgroundColor: color }}
                />
              </span>
              <span
                className={`text-right font-mono text-label-large ${count > 0 ? "text-on-surface" : "text-outline"}`}
              >
                {count}
              </span>
            </Link>
          );
        })}
      </div>
    </Panel>
  );
}
