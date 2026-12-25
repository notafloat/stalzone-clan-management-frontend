import { GearSummary } from "@/components/gear/GearChips";
import { PlayerTags } from "@/components/members/PlayerTags";
import { ModalSheet, SheetHeader } from "@/components/ui/ModalSheet";
import { button } from "@/components/ui/styles";
import {
  NO_REASON,
  POOL,
  REASON,
  sameLocation,
  type Lineup,
  type LineupLocation,
} from "@/lib/squads/lineup";
import type { SquadMember } from "./squad-member";

export type Selection = { name: string; from: LineupLocation };

/** Where dragging doesn't work, a tap on a nickname opens this. */
export function MoveSheet({
  selection,
  member,
  lineup,
  onEditTags,
  onMove,
  onMakeLeader,
  onClose,
}: {
  selection: Selection;
  /** Undefined for guests. */
  member?: SquadMember;
  lineup: Lineup;
  /** Only for those with access to tags. */
  onEditTags?: () => void;
  onMove: (target: LineupLocation) => void;
  /** For a player in a squad who doesn't lead it. */
  onMakeLeader?: () => void;
  onClose: () => void;
}) {
  const targets: {
    label: string;
    count: string;
    location: LineupLocation;
    isFull?: boolean;
  }[] = [
    ...lineup.squads.map((squad) => ({
      label: squad.name,
      count: `${squad.players.length}/${squad.size}`,
      location: { kind: "squad", id: squad.id } as LineupLocation,
      isFull: squad.players.length >= squad.size,
    })),
    {
      label: "По причине",
      count: String(lineup.absentReason.length),
      location: REASON,
    },
    {
      label: "Без причины",
      count: String(lineup.absentNo.length),
      location: NO_REASON,
    },
    { label: "В состав клана", count: "", location: POOL },
  ];
  const { from } = selection;
  const whereNow =
    from.kind === "squad"
      ? lineup.squads.find(({ id }) => id === from.id)?.name
      : { pool: "в составе", reason: "по причине", no: "без причины" }[
          from.kind
        ];

  return (
    <ModalSheet label={`Переместить: ${selection.name}`} onClose={onClose}>
      <SheetHeader onClose={onClose}>
        <div className="truncate text-title-large">{selection.name}</div>
        <div className="text-body-medium text-on-surface-variant">
          Переместить · сейчас: {whereNow}
        </div>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4 pb-4">
        {member && (member.tags.length > 0 || onEditTags) && (
          <div className="flex flex-wrap items-center gap-2">
            <PlayerTags tags={member.tags} />
            {onEditTags && (
              <button
                type="button"
                onClick={onEditTags}
                className={button("outlined", "small")}
              >
                Пометки
              </button>
            )}
          </div>
        )}
        {member?.gear && <GearSummary row={member.gear} />}
        {onMakeLeader && (
          <button
            type="button"
            onClick={onMakeLeader}
            className={button("tonal", "small")}
          >
            Сделать лидером отряда
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          {targets.map(({ label, count, location, isFull }) => {
            const isCurrent = sameLocation(location, selection.from);
            return (
              <button
                // Squads can share a name, and even their count.
                key={location.kind === "squad" ? location.id : location.kind}
                type="button"
                disabled={isCurrent || isFull}
                onClick={() => onMove(location)}
                className={`flex h-13 cursor-pointer items-center justify-between gap-2 rounded-md border-0 state-layer px-3.5 text-left text-label-large disabled:cursor-default ${
                  isCurrent
                    ? "bg-secondary-container text-on-secondary-container"
                    : "bg-surface-container-high text-on-surface disabled:opacity-38"
                }`}
              >
                <span className="truncate">{label}</span>
                <span className="font-mono text-label-medium">{count}</span>
              </button>
            );
          })}
        </div>
      </div>
    </ModalSheet>
  );
}
