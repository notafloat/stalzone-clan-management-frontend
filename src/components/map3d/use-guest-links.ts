"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuestLink } from "@/lib/map3d/guests";

const EVERY_MS = 10_000;
const FAILURE = "Не получилось. Проверьте связь и попробуйте ещё раз.";

/** The links for guests and who asks to come in, kept up to date while the page is looked at. */
export function useGuestLinks(isOn: boolean) {
  const [links, setLinks] = useState<GuestLink[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  /** An answer from before the last change must not undo it on the screen. */
  const changes = useRef(0);

  useEffect(() => {
    if (!isOn) return;
    let isGone = false;
    async function load() {
      if (document.hidden) return;
      const before = changes.current;
      try {
        const res = await fetch("/api/map3d/guests");
        if (!res.ok) throw new Error(`The site answered ${res.status}`);
        const next: GuestLink[] = await res.json();
        if (!isGone && before === changes.current) setLinks(next);
      } catch {
        // The next time, maybe. What is on the screen stays.
      }
    }
    void load();
    const timer = setInterval(() => void load(), EVERY_MS);
    const onVisible = () => void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      isGone = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isOn]);

  /** Every change answers with all the links, or null if it wasn't made. */
  const change = useCallback(
    async (action: () => Promise<GuestLink[] | null>) => {
      setIsBusy(true);
      setProblem(null);
      changes.current++;
      const next = await action().catch(() => null);
      changes.current++;
      setIsBusy(false);
      if (next) setLinks(next);
      else setProblem(FAILURE);
      return next !== null;
    },
    [],
  );

  return { links, problem, isBusy, change };
}
