"use client";

import { useEffect, useState, useTransition } from "react";
import { LocalTime } from "@/components/LocalTime";
import { syncNow, type SyncResult } from "@/app/sync-actions";

const RESULT_SHOWN_MS = 4000;

const RESULT_TEXT: Record<SyncResult["status"], string> = {
  updated: "Обновлено",
  fresh: "Уже свежие",
  failed: "API не отвечает",
};

function resultTitle(result: SyncResult) {
  if (result.status === "fresh") {
    return "Данные проверялись меньше минуты назад";
  }
  if (result.status === "failed") return "Не удалось получить данные из API";
  const notChecked =
    result.failed > 0 ? `, не проверено: ${result.failed}` : "";
  return `Изменений: ${result.events}${notChecked}`;
}

/** When the data was last checked in the API, and a button to check it right now. */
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

  const isFailed = result?.status === "failed";
  return (
    <button
      type="button"
      title={
        result
          ? resultTitle(result)
          : "Данные проверялись в STALZONE API в это время. Нажмите, чтобы проверить сейчас"
      }
      aria-label="Обновить данные из STALZONE API"
      disabled={isPending}
      onClick={sync}
      className="flex h-8 flex-none cursor-pointer items-center gap-2 rounded-md border border-solid border-line-227 bg-surface px-2.5 font-jetbrains-mono text-[12px] text-ink-soft hover:bg-hover disabled:cursor-wait"
    >
      <span
        className={`size-1.75 rounded-full ${isFailed ? "bg-tone-red-55" : "bg-[oklch(0.66_0.15_150)]"}`}
      />
      <span className="hidden min-[1180px]:inline">API ·</span>
      <LocalTime value={time} format="time" />
      <span
        aria-hidden
        className={`text-[14px] leading-none ${isPending ? "animate-spin" : ""}`}
      >
        ↻
      </span>
      <span
        role="status"
        className="hidden font-golos text-[12.5px] min-[1180px]:inline"
      >
        {isPending
          ? "Проверяю…"
          : result
            ? RESULT_TEXT[result.status]
            : "Обновить"}
      </span>
    </button>
  );
}
