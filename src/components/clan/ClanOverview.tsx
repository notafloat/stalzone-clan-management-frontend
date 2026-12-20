import { connection } from "next/server";
import { LocalTime } from "@/components/LocalTime";
import { PageHeader } from "@/components/ui/PageHeader";
import { getDb } from "@/lib/db/client";
import { headcountByDay } from "@/lib/members/clan-stats";
import {
  getCurrentMembership,
  getDataUpdatedAt,
  getRoster,
} from "@/lib/members/roster";
import { getMemberships } from "@/lib/members/store";
import { getAbsenceRules } from "@/lib/settings/store";
import { AttentionList } from "./AttentionList";
import { ClanStats } from "./ClanStats";
import { HeadcountChart } from "./HeadcountChart";
import { RankBreakdown } from "./RankBreakdown";
import { RecentJoins } from "./RecentJoins";

const CLAN_PATH = "/clan";

export async function ClanOverview() {
  await connection();
  const db = getDb();
  const [{ clan }, members, updatedAt, rules, stored] = await Promise.all([
    getCurrentMembership(CLAN_PATH),
    getRoster(CLAN_PATH),
    getDataUpdatedAt(),
    getAbsenceRules(),
    db ? getMemberships(db) : [],
  ]);
  const now = new Date();
  // Without the tracker's history, only today's members are known.
  const memberships =
    stored.length > 0
      ? stored
      : members.map(({ joinTime }) => ({ joinedAt: joinTime, leftAt: null }));

  return (
    <>
      <PageHeader
        title={`[${clan.info.tag}] ${clan.info.name}`}
        supporting={clan.info.description}
      >
        <div className="text-body-medium text-on-surface-variant">
          Данные STALZONE API на{" "}
          <span className="font-mono">
            <LocalTime value={updatedAt} format="dateTime" />
          </span>
        </div>
      </PageHeader>
      <ClanStats clan={clan.info} members={members} now={now} />
      <div className="flex flex-wrap gap-4 medium:gap-5">
        <HeadcountChart
          days={headcountByDay(
            memberships,
            new Date(clan.info.registrationTime),
            now,
          )}
        />
        <RankBreakdown members={members} />
      </div>
      <div className="flex flex-wrap items-start gap-4 medium:gap-5">
        <AttentionList members={members} rules={rules} />
        <RecentJoins members={members} />
      </div>
    </>
  );
}
