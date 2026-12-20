"use client";

import { useEffect, useState, useTransition } from "react";
import { syncNow, type SyncResult } from "@/app/sync-actions";
import { LocalTime } from "@/components/LocalTime";
import { Icon } from "@/components/ui/Icon";
import { SYNC } from "@/components/ui/icons";
import { Snackbar } from "@/components/ui/Snackbar";

const RESULT_SHOWN_MS = 4000;

function resultText(result: SyncResult) {
  if (result.status === "fresh") {
    return "Синхронизация была меньше минуты назад";
  }
  if (result.status === "failed")
    return "Не удалось синхронизироваться: API не ответил";
  const notChecked =
    result.failed > 0 ? `, не проверено: ${result.failed}` : "";
  return `Синхронизировано. Изменений: ${result.events}${notChecked}`;
}

/** When the site last synced with the API, and a button to sync right now. */
export function SyncButton({ time }: { time: Date }) {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<SyncResult | null>(null);

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), RESULT_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const sync = () =>
    startTransition(async () => {
      setResult(
        await syncNow().catch((): SyncResult => ({ status: "failed" })),
      );
    });

  return (
    <>
      <button
        type="button"
        title="Сайт сам забирает данные из STALZONE API каждую минуту. Нажмите, чтобы синхронизировать сейчас"
        aria-label={
          isPending
            ? "Идёт синхронизация с STALZONE API"
            : "Синхронизировать с STALZONE API"
        }
        disabled={isPending}
        onClick={sync}
        className="flex h-10 flex-none cursor-pointer items-center gap-2 rounded-full border border-solid border-outline-variant bg-transparent state-layer pr-4 pl-3.5 text-left text-on-surface-variant disabled:cursor-wait"
      >
        <Icon
          path={SYNC}
          size={20}
          className={`text-primary ${isPending ? "animate-spin" : ""}`}
        />
        <span className="flex flex-col leading-none">
          <span className="text-label-small max-medium:hidden">
            {isPending ? "Синхронизация…" : "Синхронизировано"}
          </span>
          <span className="font-mono text-label-medium text-on-surface medium:mt-0.5">
            <LocalTime value={time} format="time" />
          </span>
        </span>
      </button>
      {(isPending || result) && (
        <Snackbar isError={result?.status === "failed"}>
          {isPending || !result
            ? "Синхронизация с STALZONE API…"
            : resultText(result)}
        </Snackbar>
      )}
    </>
  );
}
