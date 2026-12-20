"use client";

import { useState, useTransition } from "react";
import { saveFavorite } from "@/app/auction/actions";
import { Icon } from "@/components/ui/Icon";
import { STAR, STAR_FILLED } from "@/components/ui/icons";
import { button } from "@/components/ui/styles";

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
        <span role="alert" className="text-body-small text-error">
          Не удалось сохранить
        </span>
      )}
      <button
        type="button"
        onClick={toggle}
        disabled={isSaving}
        aria-pressed={isOn}
        aria-label="В избранном"
        className={button(isOn ? "tonal" : "outlined", "small")}
      >
        <Icon path={isOn ? STAR_FILLED : STAR} size={18} />
        <span className="max-medium:hidden">
          {isOn ? "В избранном" : "В избранное"}
        </span>
      </button>
    </span>
  );
}
