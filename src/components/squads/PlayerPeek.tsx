"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GearSummary } from "@/components/gear/GearChips";
import { PlayerTags } from "@/components/members/PlayerTags";
import { RANK_BY_ID } from "@/lib/members/members";
import type { SquadMember } from "./squad-member";

const DELAY_MS = 250;
const WIDTH = 340;
const GAP = 8;
const HEADER_HEIGHT = 64;

type Position = { left: number; top?: number; bottom?: number };

/** Beside the nickname, growing up or down to wherever there is more room. */
function besideOf(element: Element): Position {
  const rect = element.getBoundingClientRect();
  const isRoomRight = rect.right + GAP + WIDTH <= window.innerWidth;
  return {
    left: isRoomRight
      ? rect.right + GAP
      : Math.max(GAP, rect.left - GAP - WIDTH),
    ...(rect.top < window.innerHeight / 2
      ? { top: Math.max(HEADER_HEIGHT, rect.top) }
      : { bottom: Math.max(GAP, window.innerHeight - rect.bottom) }),
  };
}

/** What a player has, shown while the mouse rests on their nickname. */
export function usePlayerPeek() {
  const [peek, setPeek] = useState<{
    member: SquadMember;
    position: Position;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setPeek(null);
  }, []);
  const showSoon = useCallback((member: SquadMember, element: Element) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => setPeek({ member, position: besideOf(element) }),
      DELAY_MS,
    );
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  return { peek, showSoon, hide };
}

/** Lets the mouse through, so it never gets in the way of dragging. */
export function PlayerPeek({
  member,
  position,
}: {
  member: SquadMember;
  position: Position;
}) {
  return (
    <div
      role="tooltip"
      style={{ ...position, width: WIDTH }}
      className="pointer-events-none fixed z-48 flex flex-col gap-2.5 rounded-lg border border-solid border-line-227 bg-surface p-3.5 text-ink shadow-[0_10px_30px_rgba(23,25,30,0.25)]"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-[15px] font-semibold">{member.name}</span>
        <span className="text-[12.5px] text-muted">
          {RANK_BY_ID[member.rank]?.label}
        </span>
        <PlayerTags tags={member.tags} />
      </div>
      {member.gear && <GearSummary row={member.gear} />}
    </div>
  );
}
