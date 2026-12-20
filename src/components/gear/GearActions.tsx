"use client";

import { useState } from "react";
import { button } from "@/components/ui/styles";
import type { PlayerGear } from "@/lib/gear/gear";
import { GearEditor } from "./GearEditor";
import { GearScreenshots } from "./GearScreenshots";

const PANEL_BUTTON = button("outlined", "small");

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
    <div className="flex flex-none gap-2">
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
