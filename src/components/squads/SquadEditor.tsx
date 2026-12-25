"use client";

import { useEffect, useMemo, useState, type DragEvent } from "react";
import { GearName } from "@/components/gear/GearChips";
import { PlayerTags } from "@/components/members/PlayerTags";
import { TagDialog } from "@/components/members/TagDialog";
import { Icon } from "@/components/ui/Icon";
import { ADD, STAR_FILLED } from "@/components/ui/icons";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { SearchField } from "@/components/ui/SearchField";
import { Snackbar } from "@/components/ui/Snackbar";
import { ICON_BUTTON, INLINE_FIELD, TEXT_FIELD } from "@/components/ui/styles";
import { foldText } from "@/lib/fold";
import { gradeColor, type PlayerGear } from "@/lib/gear/gear";
import { CLAN_RANKS, RANK_BY_ID } from "@/lib/members/members";
import { knownTags } from "@/lib/members/tags";
import {
  leaderOf,
  makeLeader,
  MAX_GUESTS,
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

const CARD = "rounded-md bg-surface-container-low";
const CARD_HEAD = "flex h-11 flex-none items-center gap-2 px-3";
const EMPTY_SLOT =
  "grid h-9 place-items-center rounded-sm border border-dashed border-outline-variant text-body-small text-on-surface-variant";
const BAR_BUTTON =
  "state-layer h-8 cursor-pointer rounded-full border-0 bg-transparent px-3 text-label-large text-inverse-primary";
const COUNT = "flex-none rounded-full px-2 py-0.5 font-mono text-label-medium";

const HELP =
  "Перетаскивайте ники мышью. Без мыши: кликните ник, затем кликните отряд. Двойной клик по нику вернёт его в состав. Название отряда можно переименовать. Чтобы поменять игроков местами, перетащите ник прямо на игрока в полном отряде. Первый в отряде — его лидер, он отмечен звёздочкой и полоской цвета легендарки: чтобы назначить другого, перетащите его на лидера или кликните ник и нажмите «Сделать лидером». Наведите на ник, чтобы посмотреть снаряжение: «?» стоит у предметов, которые никто не подтвердил. Пометки меняются после клика по нику.";

/** The leader's stripe has the game's legendary colour in place of the rank's. */
const LEADER_COLOR = gradeColor("yellow");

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
  canEditTags,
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
  canEditTags: boolean;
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

  /** Shows where a player can go, and where they would go now. */
  const zoneOutline = (isActive: boolean) =>
    isActive
      ? "outline-3 outline-primary"
      : selection && !isMobile
        ? "outline-2 outline-primary-container"
        : "";

  function renderChip(
    name: string,
    from: LineupLocation,
    found: PlayerGear[] = [],
    /** For a guest in the pool, who can be taken off the list. */
    onRemove?: () => void,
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
    const isLeader = isSquadLeader(name, from);
    return (
      <div
        key={name}
        draggable={!isMobile}
        title={
          [isLeader && "Лидер отряда", !member && "Не в клане"]
            .filter(Boolean)
            .join(" · ") || undefined
        }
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
        className={`flex min-h-9 min-w-0 cursor-pointer items-center overflow-hidden rounded-sm border state-layer text-body-medium select-none ${
          member ? "border-transparent" : "border-dashed border-outline"
        } ${name === me ? "font-bold" : "font-medium"} ${
          isSelected
            ? "bg-secondary-container text-on-secondary-container"
            : name === me
              ? "bg-mine"
              : "bg-surface-container-high"
        }`}
      >
        <span
          className="w-1 flex-none self-stretch"
          style={{
            backgroundColor: isLeader
              ? LEADER_COLOR
              : (rank?.color ?? "transparent"),
          }}
        />
        <span className="min-w-0 flex-1 py-1 pr-2 pl-2.25">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {isLeader && <Icon path={STAR_FILLED} size={14} />}
            <span className="max-w-full truncate">{name}</span>
            {member && <PlayerTags tags={member.tags} />}
          </span>
          {items.map((item) => (
            <span
              key={item.id}
              data-gear-item={item.id}
              className="flex items-center gap-1.25 text-body-small text-on-surface-variant"
            >
              <GearName item={item} />
            </span>
          ))}
        </span>
        {onRemove && (
          <span className="mr-0.5 flex-none">
            <RemoveButton
              label={`Убрать гостя ${name}`}
              onClick={(event) => {
                event.stopPropagation();
                onRemove();
              }}
            />
          </span>
        )}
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
    if (lineup.guests.length >= MAX_GUESTS) {
      onToast(`Гостей может быть не больше ${MAX_GUESTS}`);
      return;
    }
    onCommit({ ...lineup, guests: [...lineup.guests, name] });
    setGuestName("");
  }

  function isSquadLeader(name: string, from: LineupLocation) {
    if (from.kind !== "squad") return false;
    const squad = lineup.squads.find(({ id }) => id === from.id);
    return squad !== undefined && leaderOf(squad) === name;
  }

  /** For a selected player in a squad who doesn't lead it. */
  function leaderAction(chosen: Selection) {
    const { from, name } = chosen;
    if (from.kind !== "squad" || isSquadLeader(name, from)) return undefined;
    return () => {
      onCommit(makeLeader(lineup, from.id, name));
      setSelection(null);
      onToast(`${name} — лидер отряда`);
    };
  }

  function removeGuest(name: string) {
    if (selection?.name === name) setSelection(null);
    hidePeek();
    onCommit({
      ...lineup,
      guests: lineup.guests.filter((guest) => guest !== name),
    });
    onToast(`«${name}» убран из списка · «Отменить» вернёт`);
  }

  const selected = selection ? memberOf(selection.name) : undefined;
  const onMakeLeader = selection ? leaderAction(selection) : undefined;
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
          className={`top-20 flex flex-col ${CARD} ${
            isMobile ? "static" : "sticky max-h-[calc(100dvh-96px)]"
          } ${zoneOutline(pool.isActive)}`}
        >
          <div className={`${CARD_HEAD} justify-between`}>
            <h2 className="text-title-small">Состав клана</h2>
            <span
              className={`${COUNT} bg-surface-container-highest text-on-surface`}
            >
              {poolNames.length}
            </span>
          </div>
          {/* A click beside the fields moves the chosen player here. */}
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex px-2.5 pb-2.5"
          >
            <SearchField
              label="Ник, пометка, предмет"
              value={poolQuery}
              onChange={setPoolQuery}
            />
          </div>
          <div
            className={`grid min-h-15 flex-1 auto-rows-max content-start gap-1 overflow-auto px-2.5 pb-2.5 ${isMobile ? "grid-cols-2" : "grid-cols-[minmax(0,1fr)]"}`}
          >
            {visiblePool.map(({ name, found }) =>
              renderChip(
                name,
                POOL,
                found,
                memberOf(name) ? undefined : () => removeGuest(name),
              ),
            )}
            {visiblePool.length === 0 && (
              <div className="col-span-full px-1 py-3.5 text-center text-body-small text-on-surface-variant">
                {poolNames.length === 0
                  ? "Все распределены"
                  : "Никого не найдено"}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1 border-t border-solid border-outline-variant/50 p-2.5">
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
              className={`${TEXT_FIELD} h-9 min-w-0 flex-1 px-2.5`}
            />
            <button
              type="button"
              title="Добавить гостя"
              aria-label="Добавить гостя"
              onClick={(event) => {
                event.stopPropagation();
                addGuest();
              }}
              className={`${ICON_BUTTON} size-9`}
            >
              <Icon path={ADD} size={20} />
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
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
                  className={`flex min-h-59 flex-col ${CARD} ${zoneOutline(zone.isActive)}`}
                >
                  <div className="flex h-11 items-center gap-1 pr-1.5 pl-1.5">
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
                      className={`${INLINE_FIELD} h-8 min-w-0 flex-1 px-1.5 text-title-small`}
                    />
                    <span
                      className={`${COUNT} ${
                        isFull
                          ? "bg-success-container text-on-success-container"
                          : "bg-surface-container-highest text-on-surface"
                      }`}
                    >
                      {count}/{squad.size}
                    </span>
                    <RemoveButton
                      label={`Удалить отряд ${squad.name}`}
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
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-1 px-2 pb-2">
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
              className={`${CARD} ${zoneOutline(reasonBox.isActive)}`}
            >
              <div className={CARD_HEAD}>
                <h2 className="text-title-small">Отсутствуют по причине</h2>
                <span
                  className={`${COUNT} bg-success-container text-on-success-container`}
                >
                  {lineup.absentReason.length}
                </span>
              </div>
              <div className="flex min-h-15 flex-col gap-1 px-2 pb-2">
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
                      className={`${TEXT_FIELD} h-9 min-w-0 px-2.5`}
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
              className={`${CARD} ${zoneOutline(noBox.isActive)}`}
            >
              <div className={CARD_HEAD}>
                <h2 className="text-title-small">Отсутствуют без причины</h2>
                <span
                  className={`${COUNT} bg-error-container text-on-error-container`}
                >
                  {lineup.absentNo.length}
                </span>
              </div>
              <div className="grid min-h-15 grid-cols-[repeat(auto-fill,minmax(150px,1fr))] content-start gap-1 px-2 pb-2">
                {lineup.absentNo.map((name) => renderChip(name, NO_REASON))}
                {lineup.absentNo.length === 0 && (
                  <div className={`${EMPTY_SLOT} col-span-full`}>
                    Перетащите сюда
                  </div>
                )}
              </div>
            </div>
          </div>

          <p className="max-w-245 text-body-small text-on-surface-variant">
            {HELP}
          </p>
          <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-body-small text-on-surface-variant">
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
              <span className="size-2.5 rounded-full border border-dashed border-outline" />
              не в клане
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-xs"
                style={{ backgroundColor: LEADER_COLOR }}
              />
              лидер отряда
            </span>
          </div>
        </div>
      </div>

      {selection && !isMobile && (
        <Snackbar>
          <span>
            Выбран <b>{selection.name}</b> — кликните отряд или список
          </span>
          <span className="-mr-2 flex flex-none gap-1">
            {onMakeLeader && (
              <button
                type="button"
                onClick={onMakeLeader}
                className={BAR_BUTTON}
              >
                Сделать лидером
              </button>
            )}
            {selected && canEditTags && (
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
        </Snackbar>
      )}

      {selection && isMobile && (
        <MoveSheet
          selection={selection}
          member={selected}
          lineup={lineup}
          onEditTags={
            canEditTags ? () => setTagged(selected ?? null) : undefined
          }
          onMove={(target) => move(selection.name, selection.from, target)}
          onMakeLeader={onMakeLeader}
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
