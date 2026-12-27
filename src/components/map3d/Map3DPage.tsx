"use client";

import { useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { WARNING } from "@/components/ui/icons";
import { ModalSheet, SheetHeader } from "@/components/ui/ModalSheet";
import { PageHeader } from "@/components/ui/PageHeader";
import { button } from "@/components/ui/styles";
import type { MapManifest } from "@/lib/map3d/manifest";
import { guestRoom } from "@/lib/map3d/rooms";
import { GuestAccess, WaitingGuests, waitingIn } from "./GuestAccess";
import { Map3DView, type Map3DViewProps } from "./Map3DView";
import { useMapSettings } from "./stores";
import { useGuestLinks } from "./use-guest-links";

export function Map3DPage({
  manifest,
  rooms,
  initialRoom = null,
  hasLobbies = false,
  managesAllLobbies = false,
  children,
  ...props
}: {
  manifest: MapManifest;
  /** To be in from the start. */
  initialRoom?: string | null;
  /** Lets people without an account onto the map. */
  hasLobbies?: boolean;
  /** Everybody's, not only their own. */
  managesAllLobbies?: boolean;
  /** Beside the title. */
  children?: ReactNode;
} & Pick<Map3DViewProps, "rooms" | "me" | "saves" | "canEdit" | "isGuest">) {
  const settings = useMapSettings();
  const roomRef = useRef(initialRoom);
  const [room, setRoom] = useState(initialRoom);
  const enterRef = useRef<((room: string) => void) | null>(null);
  const guests = useGuestLinks(hasLobbies);
  // Of a link that was made just now, too.
  const newRooms = (guests.links ?? [])
    .filter(({ isOpen }) => isOpen)
    .map(({ id, name }) => ({ id: guestRoom(id), label: `Лобби: ${name}` }))
    .filter(({ id }) => !rooms.some((room) => room.id === id));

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
      >
        {children}
        {hasLobbies && (
          <LobbyButton
            guests={guests}
            managesAll={managesAllLobbies}
            onEnter={(id) => enterRef.current?.(guestRoom(id))}
          />
        )}
      </PageHeader>
      {settings ? (
        // Another quality needs everything loaded anew.
        <Map3DView
          key={settings.quality}
          manifest={manifest}
          rooms={[...rooms, ...newRooms]}
          settings={settings}
          roomRef={roomRef}
          room={room}
          onRoom={setRoom}
          enterRef={enterRef}
          waiting={waitingIn(guests.links).length}
          lobby={hasLobbies && <WaitingGuests {...guests} />}
          {...props}
        />
      ) : (
        <div className="min-h-96 flex-1 rounded-md bg-surface-container-low" />
      )}
    </>
  );
}

function LobbyButton({
  guests,
  managesAll,
  onEnter,
}: {
  guests: ReturnType<typeof useGuestLinks>;
  managesAll: boolean;
  onEnter: (linkId: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const waiting = waitingIn(guests.links).length;
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={button(waiting > 0 ? "filled" : "outlined")}
      >
        {waiting > 0 ? `Лобби: ждут ${waiting}` : "Лобби"}
      </button>
      {isOpen && (
        <ModalSheet label="Лобби 3D-карты" onClose={() => setIsOpen(false)}>
          <SheetHeader onClose={() => setIsOpen(false)}>
            <h2 className="text-title-large">Лобби 3D-карты</h2>
          </SheetHeader>
          <div className="px-4 pb-6">
            <GuestAccess
              {...guests}
              managesAll={managesAll}
              onEnter={(id) => {
                onEnter(id);
                setIsOpen(false);
              }}
            />
          </div>
        </ModalSheet>
      )}
    </>
  );
}
