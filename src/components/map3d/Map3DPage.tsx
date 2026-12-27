"use client";

import { useRef } from "react";
import { Icon } from "@/components/ui/Icon";
import { WARNING } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import type { MapManifest } from "@/lib/map3d/manifest";
import { Map3DView, type Map3DViewProps, type RoomOption } from "./Map3DView";
import { useMapSettings } from "./stores";
import { CLAN_ROOM, squadRoom } from "@/lib/map3d/rooms";

export function Map3DPage({
  manifest,
  squads,
  ...props
}: {
  manifest: MapManifest;
  squads: { id: string; name: string }[];
} & Pick<Map3DViewProps, "me" | "saves" | "canEdit">) {
  const settings = useMapSettings();
  const roomRef = useRef<string | null>(null);
  const rooms: RoomOption[] = [
    { id: CLAN_ROOM, label: "Весь клан" },
    ...squads.map(({ id, name }) => ({ id: squadRoom(id), label: name })),
  ];

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            3D-карта: Бердовка
            <span className="rounded-full bg-tertiary-container px-3 py-1 text-label-large text-on-tertiary-container">
              Альфа
            </span>
          </span>
        }
        supporting={
          <span className="flex items-start gap-2">
            <Icon path={WARNING} size={20} className="text-warning" />
            <span>
              Не хватает около 2 000 предметов, в основном мелочи, и, возможно,
              части деревьев вдоль улиц. Постройки в игре могут ставиться иначе.
              Важные позиции сверяйте с игрой.
            </span>
          </span>
        }
      />
      {settings ? (
        // Another quality needs everything loaded anew.
        <Map3DView
          key={settings.quality}
          manifest={manifest}
          rooms={rooms}
          settings={settings}
          roomRef={roomRef}
          {...props}
        />
      ) : (
        <div className="min-h-96 flex-1 rounded-md bg-surface-container-low" />
      )}
    </>
  );
}
