"use client";

import { useState } from "react";
import type { PlayerGear } from "@/lib/gear/gear";
import { GearEditor } from "./GearEditor";
import { GearScreenshots } from "./GearScreenshots";

const PANEL_BUTTON =
  "h-7 cursor-pointer rounded-[5px] border border-solid border-edge-217 bg-surface px-2.5 text-[12.5px] font-medium text-ink hover:bg-hover";

type Player = { uuid: string; name: string };

export function GearActions({
  player,
  gear,
  editable,
}: {
  player: Player;
  gear: PlayerGear[];
  editable: Player[];
}) {
  const [dialog, setDialog] = useState<"editor" | "screenshots" | null>(null);
  const close = () => setDialog(null);

  return (
    <div className="flex flex-none gap-1.5">
      <button
        type="button"
        data-gear-screenshots
        onClick={() => setDialog("screenshots")}
        className={PANEL_BUTTON}
      >
        Скриншот
      </button>
      <button
        type="button"
        data-gear-edit
        onClick={() => setDialog("editor")}
        className={PANEL_BUTTON}
      >
        Изменить
      </button>
      {dialog === "editor" && (
        <GearEditor player={player} gear={gear} onClose={close} />
      )}
      {dialog === "screenshots" && (
        <GearScreenshots
          players={editable}
          fallbackUuid={player.uuid}
          knownGear={{ [player.uuid]: gear }}
          onClose={close}
        />
      )}
    </div>
  );
}
