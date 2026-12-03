import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";
import { pluralRu } from "@/lib/plural";
import type { ClanInfo } from "@/lib/stalzone/types";

const VIEWS = [
  { id: "list", label: "Список", href: "/members" },
  { id: "gear", label: "Снаряжение", href: "/members?view=gear" },
] as const;

export type MembersViewId = (typeof VIEWS)[number]["id"];

export function MembersHeader({
  clan,
  memberCount,
  updatedAt,
  view,
}: {
  clan: ClanInfo;
  memberCount: number;
  updatedAt: Date;
  view: MembersViewId;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-2.5 gap-y-6 border-b border-solid border-line pb-4">
      <div>
        <div className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
          Состав клана
        </div>
        <h1 className="mt-1.5 text-[clamp(22px,3vw,28px)] leading-[1.15] font-semibold tracking-[-0.01em]">
          [{clan.tag}] {clan.name}
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <div className="font-jetbrains-mono text-[12.5px] leading-snug text-muted antialiased">
          <span className="inline-flex flex-wrap items-center gap-x-1.5">
            <span>
              {memberCount}{" "}
              {pluralRu(memberCount, ["участник", "участника", "участников"])}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              обновлено <LocalTime value={updatedAt} format="dateTime" />
            </span>
          </span>
        </div>
        <nav
          aria-label="Вид состава"
          className="flex gap-0.5 rounded-[7px] bg-track p-0.75"
        >
          {VIEWS.map(({ id, label, href }) => (
            <Link
              key={id}
              href={href}
              aria-current={view === id ? "page" : undefined}
              className={`flex h-7 items-center rounded-[5px] px-3 text-[13px] font-medium whitespace-nowrap no-underline ${
                view === id
                  ? "bg-surface text-ink shadow-[0_1px_2px_rgba(23,25,30,0.14)]"
                  : "bg-transparent text-ink-soft"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
