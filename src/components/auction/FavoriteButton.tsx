"use client";

import { useState, useTransition } from "react";
import { saveFavorite } from "@/app/auction/actions";

/** A star that keeps the item on the member's auction page, and its history collected. */
export function FavoriteButton({
  itemId,
  isFavorite,
}: {
  itemId: string;
  isFavorite: boolean;
}) {
  // Shown at once; put back if saving fails.
  const [isOn, setIsOn] = useState(isFavorite);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();

  function toggle() {
    const next = !isOn;
    setIsOn(next);
    setHasFailed(false);
    startSaving(async () => {
      const ok = await saveFavorite(itemId, next).catch(() => false);
      if (!ok) {
        setIsOn(!next);
        setHasFailed(true);
      }
    });
  }

  return (
    <span className="flex flex-none items-center gap-2">
      {hasFailed && (
        <span role="alert" className="text-[12.5px] text-tone-red-55">
          Не удалось сохранить
        </span>
      )}
      <button
        type="button"
        onClick={toggle}
        disabled={isSaving}
        aria-pressed={isOn}
        className={`flex h-9 cursor-pointer items-center gap-2 rounded-md border border-solid px-3 text-[13.5px] font-medium ${
          isOn
            ? "border-tone-amber-52 bg-surface text-ink"
            : "border-line bg-surface text-ink-soft"
        }`}
      >
        <span
          aria-hidden
          className={`text-[16px] leading-none ${isOn ? "text-tone-amber-52" : "text-muted"}`}
        >
          {isOn ? "★" : "☆"}
        </span>
        <span className="max-[520px]:hidden">
          {isOn ? "В избранном" : "В избранное"}
        </span>
      </button>
    </span>
  );
}
