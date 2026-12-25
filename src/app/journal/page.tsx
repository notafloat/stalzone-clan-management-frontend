import { connection } from "next/server";
import { Suspense } from "react";
import { JournalView } from "@/components/journal/JournalView";
import { SiteShell } from "@/components/layout/SiteShell";
import { UnavailablePage } from "@/components/UnavailablePage";
import { getDb } from "@/lib/db/client";
import { getCurrentMembership, getPermissions } from "@/lib/members/roster";
import { getJournalEvents } from "@/lib/tracker/journal";

export default function JournalPage() {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Journal />
      </Suspense>
    </SiteShell>
  );
}

async function Journal() {
  await connection();
  const membership = await getCurrentMembership("/journal");
  const permissions = await getPermissions(membership);
  const canEditNotes = permissions.has("notes");
  const unavailable = (message: string) => (
    <UnavailablePage title="События клана" message={message} />
  );

  const db = getDb();
  if (!db) return unavailable("Журнал ещё не подключён к базе данных.");

  const events = await getJournalEvents(db, {
    includeNotes: canEditNotes,
  }).catch((error) => {
    console.error("Could not load the journal:", error);
    return null;
  });
  if (!events) return unavailable("Журнал временно недоступен.");

  return <JournalView events={events} canEditNotes={canEditNotes} />;
}
