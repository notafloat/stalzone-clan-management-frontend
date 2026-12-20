import { LocalTime } from "@/components/LocalTime";
import { PageHeader } from "@/components/ui/PageHeader";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import { pluralRu } from "@/lib/plural";

const VIEWS = [
  { value: "list", label: "Список", href: "/members" },
  { value: "gear", label: "Снаряжение", href: "/members?view=gear" },
] as const;

export type MembersViewId = (typeof VIEWS)[number]["value"];

export function MembersHeader({
  memberCount,
  updatedAt,
  view,
}: {
  memberCount: number;
  updatedAt: Date;
  view: MembersViewId;
}) {
  return (
    <PageHeader
      title="Состав клана"
      supporting={
        <>
          <span className="font-mono">{memberCount}</span>{" "}
          {pluralRu(memberCount, ["участник", "участника", "участников"])} ·
          обновлено{" "}
          <span className="font-mono">
            <LocalTime value={updatedAt} format="dateTime" />
          </span>
        </>
      }
    >
      <SegmentedButton label="Вид состава" options={VIEWS} value={view} />
    </PageHeader>
  );
}
