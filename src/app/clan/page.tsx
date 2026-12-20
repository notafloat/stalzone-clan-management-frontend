import { Suspense } from "react";
import { ClanOverview } from "@/components/clan/ClanOverview";
import { SiteShell } from "@/components/layout/SiteShell";

export default function ClanPage() {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <ClanOverview />
      </Suspense>
    </SiteShell>
  );
}
