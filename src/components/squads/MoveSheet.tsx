import { GearSummary } from "@/components/gear/GearChips";
import { PlayerTags } from "@/components/members/PlayerTags";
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
  onClose,
}: {
  selection: Selection;
  /** Undefined for guests. */
  member?: SquadMember;
  lineup: Lineup;
  onEditTags: () => void;
  onMove: (target: LineupLocation) => void;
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
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 bg-[rgba(23,25,30,0.32)]"
      />
      <div
        role="dialog"
        aria-label={`Переместить ${selection.name}`}
        className="fixed inset-x-0 bottom-0 z-51 max-h-[85vh] overflow-auto rounded-t-[14px] bg-surface px-3.5 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(23,25,30,0.15)]"
      >
        <div className="mx-auto mt-1 mb-3 h-1 w-9 rounded-xs bg-edge-213" />
        <div className="text-[12.5px] text-muted">
          Переместить · сейчас: {whereNow}
        </div>
        <div className="mt-0.5 mb-3.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="max-w-full truncate text-[19px] font-semibold">
            {selection.name}
          </span>
          {member && (
            <>
              <PlayerTags tags={member.tags} />
              <button
                type="button"
                onClick={onEditTags}
                className="ml-auto h-8.5 flex-none rounded-md border border-solid border-edge-217 bg-surface px-3 text-[13.5px]"
              >
                Пометки
              </button>
            </>
          )}
        </div>
        {member?.gear && (
          <div className="mb-3.5 rounded-lg border border-solid border-line-227 p-3">
            <GearSummary row={member.gear} />
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {targets.map(({ label, count, location, isFull }) => {
            const isCurrent = sameLocation(location, selection.from);
            return (
              <button
                key={label + count}
                type="button"
                disabled={isCurrent || isFull}
                onClick={() => onMove(location)}
                className={`flex h-12.5 items-center justify-between gap-2 rounded-lg border border-solid px-3 text-left text-[14.5px] font-medium ${
                  isCurrent
                    ? "border-[oklch(0.8_0.12_120)] bg-tone-lime-93"
                    : "border-edge-217 bg-surface"
                } ${isFull && !isCurrent ? "opacity-45" : ""}`}
              >
                <span className="truncate">{label}</span>
                <span className="font-jetbrains-mono text-[12.5px] text-muted">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-2.5 h-12 w-full rounded-lg border border-solid border-edge-217 bg-surface text-[15px] font-medium"
        >
          Отмена
        </button>
      </div>
    </>
  );
}
