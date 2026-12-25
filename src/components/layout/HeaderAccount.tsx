import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { formatTimeLeft } from "@/lib/dates";
import { RANK_BY_ID, REGION } from "@/lib/members/members";
import {
  getDataUpdatedAt,
  getPermissions,
  loadMembership,
} from "@/lib/members/roster";
import { AccountMenu } from "./AccountMenu";
import { SyncButton } from "./SyncButton";
import { ThemeToggle } from "./ThemeToggle";

/** Only the theme on failure: the page below reports or redirects by itself. */
export async function HeaderAccount() {
  await connection();
  const session = await getSession();
  if (!session) return <ThemeToggle />;

  const [clan, updatedAt] = await Promise.all([
    loadMembership(session.accessToken, session.characterId).catch(() => null),
    getDataUpdatedAt(),
  ]);
  if (!clan) return <ThemeToggle />;

  const { info, member } = clan;
  const permissions = await getPermissions({ session, clan });
  const rank = RANK_BY_ID[member.rank];
  return (
    <>
      <SyncButton time={updatedAt} />
      <ThemeToggle />
      <AccountMenu
        name={member.name}
        rankLabel={rank?.label ?? member.rank}
        rankBadge={rank?.badge ?? "bg-surface-container-highest"}
        clanLabel={`[${info.tag}] ${info.name} · ${REGION}`}
        sessionTimeLeft={formatTimeLeft(
          session.exp * 1000 - new Date().getTime(),
        )}
        canOpenSettings={permissions.has("settings")}
      />
    </>
  );
}
