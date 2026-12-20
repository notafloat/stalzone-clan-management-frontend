import { Suspense } from "react";
import { SiteShell } from "@/components/layout/SiteShell";
import {
  PlayerProfile,
  type PlayerParams,
} from "@/components/player/PlayerProfile";

export default function PlayerPage({ params }: { params: PlayerParams }) {
  return (
    <SiteShell width="max-w-280">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <PlayerProfile params={params} />
      </Suspense>
    </SiteShell>
  );
}
