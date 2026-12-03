"use client";

import { useEffect, useMemo, useState, type DragEvent } from "react";
import { GearName } from "@/components/gear/GearChips";
import { PlayerTags } from "@/components/members/PlayerTags";
import { TagDialog } from "@/components/members/TagDialog";
import { foldText } from "@/lib/fold";
import type { PlayerGear } from "@/lib/gear/gear";
import { CLAN_RANKS, RANK_BY_ID } from "@/lib/members/members";
import { knownTags } from "@/lib/members/tags";
import {
  movePlayer,
  NO_REASON,
  placedPlayers,
  POOL,
  REASON,
  sameLocation,
  type Lineup,
  type LineupLocation,
} from "@/lib/squads/lineup";
import { MoveSheet, type Selection } from "./MoveSheet";
import { PlayerPeek, usePlayerPeek } from "./PlayerPeek";
import type { FindMember, SquadMember } from "./squad-member";

const MAX_FOUND_ITEMS = 2;

const INPUT =
  "rounded-md border border-solid border-edge-217 bg-surface text-[13px] outline-none focus:border-ink";
const EMPTY_SLOT =
  "grid h-8.5 place-items-center rounded-[5px] border border-dashed border-edge-213 text-[12.5px] text-dim-163";
const BAR_BUTTON =
  "h-7.5 cursor-pointer rounded-[5px] border-0 bg-on-ink/12 px-3 text-[13px] text-on-ink";
const COUNT_PILL =
  "font-jetbrains-mono rounded-[10px] px-1.75 py-0.5 text-[12px] font-semibold";

const HELP =
  "Перетаскивайте ники мышью. Без мыши: кликните ник, затем кликните отряд. Двойной клик по нику вернёт его в состав. Название отряда можно переименовать. Чтобы поменять игроков местами, перетащите ник прямо на игрока в полном отряде. Наведите на ник, чтобы посмотреть снаряжение: «?» стоит у предметов, которые никто не подтвердил. Пометки меняются после клика по нику.";

/** The best of each, as gear is sorted best first. */
const bestItems = (gear: PlayerGear[]) =>
  (["armor", "weapon"] as const).flatMap(
    (kind) => gear.find((item) => item.kind === kind) ?? [],
  );

export function SquadEditor({
  lineup,
  members,
  memberOf,
  me,
  isMobile,
  showGear,
  onCommit,
  onDraft,
  onBeforeTyping,
  onToast,
}: {
  lineup: Lineup;
  members: SquadMember[];
  memberOf: FindMember;
  me: string;
  isMobile: boolean;
  /** Puts everyone's best armour and weapon under their nicknames. */
  showGear: boolean;
  /** A finished change: can be undone. */
  onCommit: (next: Lineup) => void;
  /** A change while typing: `onBeforeTyping` already saved the undo point. */
  onDraft: (update: (current: Lineup) => Lineup) => void;
  onBeforeTyping: () => void;
  onToast: (message: string) => void;
}) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [poolQuery, setPoolQuery] = useState("");
  const [guestName, setGuestName] = useState("");
  const [dragged, setDragged] = useState<Selection | null>(null);
  const [tagged, setTagged] = useState<SquadMember | null>(null);
  const { peek, showSoon, hide: hidePeek } = usePlayerPeek();

  useEffect(() => {
    if (tagged) return;
    function clearOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSelection(null);
    }
    window.addEventListener("keydown", clearOnEscape);
    return () => window.removeEventListener("keydown", clearOnEscape);
  }, [tagged]);

  const poolNames = useMemo(() => {
    const placed = placedPlayers(lineup);
    const rosterNames = new Set(members.map(({ name }) => name));
    const order = (name: string) => {
      const rank = memberOf(name)?.rank;
      return rank ? (RANK_BY_ID[rank]?.order ?? 99) : 100;
    };
    return [
      ...members.map(({ name }) => name),
      ...lineup.guests.filter((guest) => !rosterNames.has(guest)),
    ]
      .filter((name) => !placed.has(name))
      .sort((a, b) => order(a) - order(b));
  }, [lineup, members, memberOf]);

  const search = foldText(poolQuery);
  const isMatch = (text: string) => foldText(text).includes(search);
  /** `found` are the items that match, unless the nickname or a tag already does. */
  const visiblePool = poolNames.flatMap((name) => {
    const member = memberOf(name);
    if ([name, ...(member?.tags ?? [])].some(isMatch)) {
      return [{ name, found: [] }];
    }
    const found = (member?.gear?.gear ?? []).filter((item) =>
      [item, ...item.artefacts].some((part) => isMatch(part.name)),
    );
    return found.length > 0 ? [{ name, found }] : [];
  });

  function move(
    name: string,
    from: LineupLocation,
    target: LineupLocation,
    swapWith?: string,
  ) {
    const result = movePlayer(lineup, name, from, target, swapWith);
    setSelection(null);
    setDropTarget(null);
    hidePeek();
    if (result.message) onToast(result.message);
    if (result.lineup) onCommit(result.lineup);
  }

  function chipClick(name: string, from: LineupLocation) {
    if (selection?.name === name && sameLocation(selection.from, from)) {
      setSelection(null);
    } else if (selection && !isMobile && !sameLocation(selection.from, from)) {
      move(selection.name, selection.from, from, name);
    } else {
      setSelection({ name, from });
    }
  }

  function dropZone(key: string, location: LineupLocation) {
    return {
      isActive: dropTarget === key,
      handlers: {
        onDragOver(event: DragEvent) {
          if (!dragged) return;
          event.preventDefault();
          if (dropTarget !== key) setDropTarget(key);
        },
        onDrop(event: DragEvent) {
          event.preventDefault();
          setDragged(null);
          if (dragged) move(dragged.name, dragged.from, location);
          else setDropTarget(null);
        },
        onClick() {
          if (selection && !isMobile) {
            move(selection.name, selection.from, location);
          }
        },
      },
    };
  }

  const zoneShadow = (isActive: boolean) =>
    isActive
      ? "border-ink shadow-[0_0_0_3px_var(--tone-lime-93)]"
      : selection && !isMobile
        ? "shadow-[0_0_0_2px_var(--tone-lime-93)]"
        : "";

  function renderChip(
    name: string,
    from: LineupLocation,
    found: PlayerGear[] = [],
  ) {
    const member = memberOf(name);
    const rank = member && RANK_BY_ID[member.rank];
    const items =
      found.length > 0
        ? found.slice(0, MAX_FOUND_ITEMS)
        : showGear && member?.gear
          ? bestItems(member.gear.gear)
          : [];
    const isSelected =
      selection?.name === name && sameLocation(selection.from, from);
    return (
      <div
        key={name}
        draggable={!isMobile}
        title={member ? undefined : "Не в клане"}
        data-player={name}
        onPointerEnter={(event) => {
          if (member && event.pointerType === "mouse" && !dragged) {
            showSoon(member, event.currentTarget);
          }
        }}
        onPointerLeave={hidePeek}
        onDragStart={(event) => {
          hidePeek();
          setDragged({ name, from });
          event.dataTransfer.setData("text/plain", name);
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => {
          setDragged(null);
          setDropTarget(null);
        }}
        onDragOver={(event) => {
          if (dragged) event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setDragged(null);
          if (dragged && dragged.name !== name) {
            move(dragged.name, dragged.from, from, name);
          } else {
            setDropTarget(null);
          }
        }}
        onClick={(event) => {
          event.stopPropagation();
          chipClick(name, from);
        }}
        onDoubleClick={(event) => {
          event.stopPropagation();
          if (from.kind !== "pool") move(name, from, POOL);
        }}
        className={`flex min-h-8.5 min-w-0 cursor-pointer items-center overflow-hidden rounded-[5px] border text-[13.5px] select-none ${
          member ? "border-solid border-line" : "border-dashed border-dim-163"
        } ${name === me ? "bg-tone-lime-965 font-bold" : "bg-surface font-medium"} ${
          isSelected ? "shadow-[0_0_0_2px_var(--ink)]" : ""
        }`}
      >
        <span
          className="w-1 flex-none self-stretch"
          style={{ backgroundColor: rank?.color ?? "transparent" }}
        />
        <span className="min-w-0 flex-1 py-1 pr-2 pl-2.25">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="max-w-full truncate">{name}</span>
            {member && <PlayerTags tags={member.tags} />}
          </span>
          {items.map((item) => (
            <span
              key={item.id}
              data-gear-item={item.id}
              className="flex items-center gap-1.25 text-[11.5px] leading-4.5 font-normal text-ink-soft"
            >
              <GearName item={item} />
            </span>
          ))}
        </span>
      </div>
    );
  }

  function addGuest() {
    const name = guestName.trim();
    if (!name) return;
    if (lineup.guests.includes(name) || memberOf(name)) {
      onToast(`«${name}» уже есть в списке`);
      return;
    }
    onCommit({ ...lineup, guests: [...lineup.guests, name] });
    setGuestName("");
  }

  const selected = selection ? memberOf(selection.name) : undefined;
  const pool = dropZone("pool", POOL);
  const reasonBox = dropZone("reason", REASON);
  const noBox = dropZone("no", NO_REASON);

  return (
    <>
      <div
        className={`grid items-start gap-4 ${isMobile ? "grid-cols-[minmax(0,1fr)]" : "grid-cols-[236px_minmax(0,1fr)]"}`}
      >
        <aside
          {...pool.handlers}
          data-zone="pool"
          className={`top-18 flex flex-col rounded-md border border-solid border-line bg-surface ${
            isMobile ? "static" : "sticky max-h-[calc(100vh-96px)]"
          } ${zoneShadow(pool.isActive)}`}
        >
          <div className="flex h-11 flex-none items-center justify-between border-b border-solid border-line-soft px-3">
            <span className="text-sm font-semibold">Состав клана</span>
            <span className={`${COUNT_PILL} min-w-6 bg-wash text-center`}>
              {poolNames.length}
            </span>
          </div>
          <div className="px-2.5 pt-2.5 pb-1.5">
            <input
              value={poolQuery}
              onChange={(event) => setPoolQuery(event.target.value)}
              onClick={(event) => event.stopPropagation()}
              placeholder="Ник, пометка, предмет"
              aria-label="Поиск по нику, пометке или предмету"
              className={`${INPUT} h-8 w-full px-2.5`}
            />
          </div>
          <div
            className={`grid min-h-15 flex-1 auto-rows-max content-start gap-1.5 overflow-auto px-2.5 pt-1 pb-2.5 ${isMobile ? "grid-cols-2" : "grid-cols-[minmax(0,1fr)]"}`}
          >
            {visiblePool.map(({ name, found }) =>
              renderChip(name, POOL, found),
            )}
            {visiblePool.length === 0 && (
              <div className="col-span-full px-1 py-3.5 text-center text-[12.5px] text-dim-163">
                {poolNames.length === 0
                  ? "Все распределены"
                  : "Никого не найдено"}
              </div>
            )}
          </div>
          <div className="flex gap-1.5 border-t border-solid border-line-soft p-2.5">
            <input
              value={guestName}
              maxLength={40}
              onChange={(event) => setGuestName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addGuest();
                }
              }}
              onClick={(event) => event.stopPropagation()}
              placeholder="Игрок не из клана"
              aria-label="Игрок не из клана"
              className={`${INPUT} h-8 min-w-0 flex-1 px-2.5`}
            />
            <button
              type="button"
              title="Добавить гостя"
              onClick={(event) => {
                event.stopPropagation();
                addGuest();
              }}
              className="size-8 flex-none cursor-pointer rounded-md border border-solid border-edge-217 bg-surface text-base hover:bg-hover"
            >
              +
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-3.5">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3">
            {lineup.squads.map((squad) => {
              const location: LineupLocation = { kind: "squad", id: squad.id };
              const zone = dropZone(`squad:${squad.id}`, location);
              const count = squad.players.length;
              const isFull = count >= squad.size;
              return (
                <div
                  key={squad.id}
                  {...zone.handlers}
                  data-zone={`squad:${squad.id}`}
                  className={`flex min-h-59 flex-col rounded-md border border-solid border-line bg-surface ${zoneShadow(zone.isActive)}`}
                >
                  <div className="flex h-11 items-center gap-1.5 border-b border-solid border-line-soft pr-1.5 pl-3">
                    <input
                      value={squad.name}
                      maxLength={40}
                      aria-label="Название отряда"
                      onFocus={onBeforeTyping}
                      onChange={(event) => {
                        const name = event.target.value;
                        onDraft((current) => ({
                          ...current,
                          squads: current.squads.map((other) =>
                            other.id === squad.id ? { ...other, name } : other,
                          ),
                        }));
                      }}
                      onClick={(event) => event.stopPropagation()}
                      className="h-7.5 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-semibold outline-none"
                    />
                    <span
                      className={`${COUNT_PILL} flex-none ${
                        isFull
                          ? "bg-tone-green-94 text-tone-green-42"
                          : "bg-wash text-ink-soft"
                      }`}
                    >
                      {count}/{squad.size}
                    </span>
                    <button
                      type="button"
                      title="Удалить отряд"
                      onClick={(event) => {
                        event.stopPropagation();
                        onCommit({
                          ...lineup,
                          squads: lineup.squads.filter(
                            (other) => other.id !== squad.id,
                          ),
                        });
                        onToast(
                          `Отряд «${squad.name}» удалён · игроки вернулись в состав`,
                        );
                      }}
                      className="size-7 flex-none cursor-pointer rounded-sm border-0 bg-transparent text-[17px] leading-none text-muted hover:bg-wash hover:text-ink"
                    >
                      ×
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5 p-2">
                    {squad.players.map((name) => renderChip(name, location))}
                    {!isFull && (
                      <div className={EMPTY_SLOT}>
                        {count > 0
                          ? `свободно ${squad.size - count}`
                          : "Перетащите сюда"}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] items-start gap-3">
            <div
              {...reasonBox.handlers}
              data-zone="reason"
              className={`overflow-hidden rounded-md border border-solid border-tone-green-88 bg-surface ${zoneShadow(reasonBox.isActive)}`}
            >
              <div className="flex h-10.5 items-center justify-center gap-2 border-b border-solid border-tone-green-9 bg-tone-green-97 text-[13.5px] font-semibold">
                Отсутствуют по причине
                <span className={`${COUNT_PILL} bg-surface font-normal`}>
                  {lineup.absentReason.length}
                </span>
              </div>
              <div className="flex min-h-15 flex-col gap-1.5 p-2">
                {lineup.absentReason.map(({ name, reason }) => (
                  <div
                    key={name}
                    className="grid grid-cols-[minmax(0,190px)_minmax(0,1fr)] items-center gap-2"
                  >
                    {renderChip(name, REASON)}
                    <input
                      value={reason}
                      maxLength={200}
                      placeholder="причина…"
                      aria-label={`Причина: ${name}`}
                      onFocus={onBeforeTyping}
                      onChange={(event) => {
                        const text = event.target.value;
                        onDraft((current) => ({
                          ...current,
                          absentReason: current.absentReason.map((entry) =>
                            entry.name === name
                              ? { ...entry, reason: text }
                              : entry,
                          ),
                        }));
                      }}
                      onClick={(event) => event.stopPropagation()}
                      className="h-8.5 min-w-0 rounded-[5px] border border-solid border-line-227 bg-alt-250 px-2.5 text-[13px] outline-none focus:border-ink focus:bg-surface"
                    />
                  </div>
                ))}
                {lineup.absentReason.length === 0 && (
                  <div className={EMPTY_SLOT}>Перетащите сюда</div>
                )}
              </div>
            </div>

            <div
              {...noBox.handlers}
              data-zone="no"
              className={`overflow-hidden rounded-md border border-solid border-tone-red-88 bg-surface ${zoneShadow(noBox.isActive)}`}
            >
              <div className="flex h-10.5 items-center justify-center gap-2 border-b border-solid border-tone-red-9 bg-tone-red-97 text-[13.5px] font-semibold">
                Отсутствуют без причины
                <span className={`${COUNT_PILL} bg-surface font-normal`}>
                  {lineup.absentNo.length}
                </span>
              </div>
              <div className="grid min-h-15 grid-cols-[repeat(auto-fill,minmax(150px,1fr))] content-start gap-1.5 p-2">
                {lineup.absentNo.map((name) => renderChip(name, NO_REASON))}
                {lineup.absentNo.length === 0 && (
                  <div className={`${EMPTY_SLOT} col-span-full`}>
                    Перетащите сюда
                  </div>
                )}
              </div>
            </div>
          </div>

          <p className="max-w-245 text-[12.5px] leading-[1.55] text-muted">
            {HELP}
          </p>
          <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12.5px] text-ink-soft">
            {CLAN_RANKS.map(({ id, label, color }) => (
              <span key={id} className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-xs"
                  style={{ backgroundColor: color }}
                />
                {label}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border border-dashed border-muted" />
              не в клане
            </span>
          </div>
        </div>
      </div>

      {selection && !isMobile && (
        <div className="fixed bottom-21 left-1/2 z-45 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-ink py-2 pr-2 pl-4 text-[13.5px] whitespace-nowrap text-on-ink shadow-[0_10px_30px_rgba(23,25,30,0.25)] min-[760px]:bottom-6">
          <span>
            Выбран <b>{selection.name}</b> — кликните отряд или список
          </span>
          <span className="flex gap-1.5">
            {selected && (
              <button
                type="button"
                onClick={() => setTagged(selected)}
                className={BAR_BUTTON}
              >
                Пометки
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelection(null)}
              className={BAR_BUTTON}
            >
              Отмена
            </button>
          </span>
        </div>
      )}

      {selection && isMobile && (
        <MoveSheet
          selection={selection}
          member={selected}
          lineup={lineup}
          onEditTags={() => setTagged(selected ?? null)}
          onMove={(target) => move(selection.name, selection.from, target)}
          onClose={() => setSelection(null)}
        />
      )}

      {peek && !dragged && !tagged && <PlayerPeek {...peek} />}
      {tagged && (
        <TagDialog
          name={tagged.name}
          tags={tagged.tags}
          known={knownTags(members)}
          onClose={() => setTagged(null)}
        />
      )}
    </>
  );
}
