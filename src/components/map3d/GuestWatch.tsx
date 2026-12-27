"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LocalTime } from "@/components/LocalTime";
import type { GuestState, LobbyCounts } from "@/lib/map3d/guests";

const WAITING_MS = 5000;
const OTHERWISE_MS = 15_000;

/** Shows the page anew when a guest is let in, or when the map is closed to them. */
export function GuestWatch({
  lobby,
  state,
  expiresAt,
}: {
  /** Its name. */
  lobby: string;
  state: GuestState;
  expiresAt: string | null;
}) {
  const router = useRouter();
  const [until, setUntil] = useState(expiresAt);
  const [counts, setCounts] = useState<LobbyCounts | null>(null);

  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch("/api/map3d/guest");
        if (!res.ok) return;
        const now: {
          state: GuestState | null;
          expiresAt: string | null;
          lobby: LobbyCounts | null;
        } = await res.json();
        // Another time alone must not load the whole map again.
        if (now.state === state) {
          setUntil(now.expiresAt);
          setCounts(now.lobby);
        } else router.refresh();
      } catch {
        // No connection just now.
      }
    };
    if (state === "waiting") void check();
    const timer = setInterval(
      () => void check(),
      state === "waiting" ? WAITING_MS : OTHERWISE_MS,
    );
    return () => clearInterval(timer);
  }, [router, state]);

  if (state === "waiting") {
    return (
      <p className="text-body-medium text-on-surface-variant">
        {counts
          ? `В лобби ждут решения: ${counts.waiting}, уже впустили: ${counts.admitted}`
          : "Проверяю лобби…"}
      </p>
    );
  }
  if (state !== "admitted") return null;
  return (
    <p className="max-w-90 text-body-medium text-pretty text-on-surface-variant">
      Вы в лобби «{lobby}».{" "}
      {until ? (
        <>
          Доступ до <LocalTime value={until} format="dayMonthTime" />
        </>
      ) : (
        "Доступ без срока"
      )}
      . Кто ещё здесь — на карте под значком с людьми.
    </p>
  );
}
