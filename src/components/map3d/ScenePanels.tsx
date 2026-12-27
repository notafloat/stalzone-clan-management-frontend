import { useEffect, useRef, type ReactNode } from "react";
import { FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { CHEVRON_RIGHT, CLOSE, PAUSE, PLAY } from "@/components/ui/icons";
import { button, ICON_BUTTON } from "@/components/ui/styles";
import { STANCES, type Stance } from "@/lib/map3d/field";
import type { Recording } from "@/lib/map3d/recording";
import type { MapEngine, Watched } from "./engine";
import type { RulerReport, Sighting } from "./ruler";
import { useHud, type HudStore } from "./stores";
import { colourOf } from "./tools";

/** The panels lie on the map, so the page's own colours need something behind them. */
export const PANEL =
  "rounded-md bg-surface-container/92 text-on-surface shadow-level2";

const STANCE_NAMES: Record<Stance, string> = {
  stand: "Стоя",
  crouch: "Сидя",
  prone: "Лёжа",
};

const SIGHTINGS: Record<
  Sighting,
  { sign: string; title: string; look: string }
> = {
  all: { sign: "✓", title: "Простреливается", look: "text-success" },
  part: {
    sign: "½",
    title: "Видна только часть тела",
    look: "text-warning",
  },
  none: { sign: "✕", title: "Закрыто", look: "text-error" },
};

const formatMetres = (metres: number) =>
  metres.toLocaleString("ru-RU", { maximumFractionDigits: 1 });

export const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** On a touch screen there is room for one panel only, so they fold to a line. */
export type Fold = { isOpen: boolean; onToggle: () => void };

function PanelHeader({
  title,
  fold,
  closeLabel,
  onClose,
}: {
  title: ReactNode;
  fold?: Fold;
  closeLabel: string;
  onClose?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="min-w-0 text-title-small">
        {fold ? (
          <button
            type="button"
            aria-expanded={fold.isOpen}
            onClick={fold.onToggle}
            className="-ml-1 flex min-h-8 cursor-pointer items-center gap-1 rounded-sm border-0 bg-transparent p-0 text-left text-inherit"
          >
            <Icon
              path={CHEVRON_RIGHT}
              size={20}
              className={`flex-none transition-transform ${fold.isOpen ? "rotate-90" : ""}`}
            />
            <span className="min-w-0">{title}</span>
          </button>
        ) : (
          title
        )}
      </h2>
      {onClose && (
        <button
          type="button"
          aria-label={closeLabel}
          title={closeLabel}
          onClick={onClose}
          className={`${ICON_BUTTON} -mr-1 size-8 flex-none`}
        >
          <Icon path={CLOSE} size={20} />
        </button>
      )}
    </div>
  );
}

const panelLook = (fold?: Fold) =>
  `${PANEL} pointer-events-auto flex max-w-full flex-col gap-2 ${
    fold && !fold.isOpen ? "py-1 pr-2 pl-3" : "w-64 p-3"
  }`;

export function RulerPanel({
  report,
  viewMetres,
  fold,
  onClose,
}: {
  report: RulerReport;
  viewMetres: number;
  fold?: Fold;
  onClose?: () => void;
}) {
  const { metres, flat, rise, from, to, sightings, isRough } = report;
  const name = (stance: Stance | null) =>
    stance ? STANCE_NAMES[stance] : "Точка";
  const shooters: (Stance | null)[] = from ?? [null];
  const targets: (Stance | null)[] = to ?? [null];
  const header = (title: ReactNode) => (
    <PanelHeader
      title={title}
      fold={fold}
      closeLabel="Убрать линейку"
      onClose={onClose}
    />
  );
  const distance = `${formatMetres(metres)} м`;
  if (fold && !fold.isOpen) {
    // Folded, it still answers for the two standing.
    const { title, look } = SIGHTINGS[sightings[0][0]];
    return (
      <section aria-label="Линейка" className={panelLook(fold)}>
        {header(
          <>
            {distance} · <span className={look}>{title.toLowerCase()}</span>
          </>,
        )}
      </section>
    );
  }
  return (
    <section aria-label="Линейка" className={panelLook(fold)}>
      {header(distance)}
      <p className="text-body-small text-on-surface-variant">
        По земле {formatMetres(flat)} м, цель{" "}
        {Math.abs(rise) < 0.5
          ? "на той же высоте"
          : `${rise > 0 ? "выше" : "ниже"} на ${formatMetres(Math.abs(rise))} м`}
        {metres > viewMetres && ". Дальше вашей дальности видимости"}
      </p>
      <table className="w-full border-collapse text-center text-label-medium">
        <thead>
          <tr className="text-on-surface-variant">
            <th className="py-1 text-left font-normal">Вы ↓ Цель →</th>
            {targets.map((stance) => (
              <th key={stance} scope="col" className="font-normal">
                {name(stance)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shooters.map((shooter, row) => (
            <tr key={shooter}>
              <th scope="row" className="py-0.5 text-left font-normal">
                {name(shooter)}
              </th>
              {targets.map((target, column) => {
                const { sign, title, look } = SIGHTINGS[sightings[row][column]];
                return (
                  <td key={target} title={title} className={look}>
                    <span aria-hidden className="text-title-small">
                      {sign}
                    </span>
                    <span className="sr-only">{title}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-body-small text-on-surface-variant">
        {isRough
          ? "Дома на пути ещё загружаются, ответ может измениться."
          : "✓ простреливается, ½ видна часть тела, ✕ закрыто. Стекло и решётки не мешают."}
      </p>
    </section>
  );
}

export function SightPanel({
  stance,
  isEnemy,
  metres,
  fold,
  onStance,
  onHere,
  onClose,
}: {
  stance: Stance;
  /** Then it is where the enemy looks, and only they can be turned. */
  isEnemy: boolean;
  metres: number;
  fold?: Fold;
  onStance: (stance: Stance) => void;
  onHere: () => void;
  onClose: () => void;
}) {
  const title = isEnemy ? "Обзор врага" : "Обзор с позиции";
  const header = (
    <PanelHeader
      title={title}
      fold={fold}
      closeLabel="Убрать обзор"
      onClose={onClose}
    />
  );
  if (fold && !fold.isOpen) {
    return (
      <section aria-label={title} className={panelLook(fold)}>
        {header}
      </section>
    );
  }
  return (
    <section aria-label={title} className={panelLook(fold)}>
      {header}
      {!isEnemy && (
        <div className="flex flex-wrap gap-1.5">
          {STANCES.map((option) => (
            <FilterChip
              key={option}
              isSelected={option === stance}
              onClick={() => onStance(option)}
            >
              {STANCE_NAMES[option]}
            </FilterChip>
          ))}
        </div>
      )}
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-body-small">
        {[
          ["#2fbf5c", "видно целиком"],
          ["#ffb01f", "видна голова стоящего"],
          ["#4b4f55", "не видно"],
        ].map(([colour, label]) => (
          <li key={label} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-3 flex-none rounded-full"
              style={{ background: colour }}
            />
            {label}
          </li>
        ))}
      </ul>
      <p className="text-body-small text-on-surface-variant">
        В пределах {formatMetres(metres)} м. Другое место — инструмент «Обзор».
      </p>
      <button
        type="button"
        onClick={onHere}
        className={`${button("outlined", "small")} self-start`}
      >
        Оттуда, где я
      </button>
    </section>
  );
}

const SPEEDS = [0.5, 1, 2, 4];

export function ReplayBar({
  engine,
  store,
  name,
  recording,
  speed,
  watched,
  onSpeed,
  onSave,
  onClose,
}: {
  engine: MapEngine;
  store: HudStore;
  name: string;
  recording: Recording;
  speed: number;
  watched: Watched | null;
  onSpeed: (speed: number) => void;
  /** Only for a recording that isn't saved, and those who may save it. */
  onSave?: () => void;
  onClose: () => void;
}) {
  const replay = useHud(store)?.replay;
  const time = replay?.time ?? 0;
  const isPlaying = replay?.isPlaying ?? true;
  return (
    <section
      aria-label="Запись"
      className={`${PANEL} pointer-events-auto flex w-160 max-w-full flex-col gap-2 px-3 py-2`}
    >
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-title-small">{name}</h2>
        {onSave && (
          <button
            type="button"
            onClick={onSave}
            className={button("tonal", "small")}
          >
            Сохранить
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className={button("text", "small")}
        >
          Закрыть запись
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={isPlaying ? "Пауза" : "Смотреть"}
          onClick={() => engine.toggleReplay()}
          className={`${ICON_BUTTON} size-10`}
        >
          <Icon path={isPlaying ? PAUSE : PLAY} />
        </button>
        <input
          type="range"
          aria-label="Время записи"
          min={0}
          max={recording.seconds}
          step={0.1}
          value={time}
          onChange={(event) => engine.seekReplay(Number(event.target.value))}
          className="h-8 min-w-0 flex-1 cursor-pointer accent-primary"
        />
        <span className="flex-none font-mono text-label-medium">
          {formatTime(time)} / {formatTime(recording.seconds)}
        </span>
      </div>
      <ScrollRow>
        {SPEEDS.map((option) => (
          <FilterChip
            key={option}
            isSelected={option === speed}
            onClick={() => onSpeed(option)}
          >
            {String(option).replace(".", ",")}×
          </FilterChip>
        ))}
        <span className="mx-1 h-5 w-px flex-none bg-outline-variant" />
        <span className="flex-none text-label-medium text-on-surface-variant">
          Глазами:
        </span>
        {recording.tracks.map((track, index) => {
          const isSelected =
            watched?.kind === "track" && watched.index === index;
          return (
            <FilterChip
              key={index}
              isSelected={isSelected}
              icon={
                <span
                  aria-hidden
                  className="ml-1 size-3 rounded-full"
                  style={{ background: colourOf(track.number) }}
                />
              }
              onClick={() =>
                engine.watch(isSelected ? null : { kind: "track", index })
              }
            >
              {track.name}
            </FilterChip>
          );
        })}
      </ScrollRow>
    </section>
  );
}

/** One row of chips that scrolls to its sides within a panel, also by the wheel of a mouse. */
export function ScrollRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current!;
    const scroll = (event: WheelEvent) => {
      const isSideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (isSideways || row.scrollWidth <= row.clientWidth) return;
      // Or the page would scroll as well. React's own listener isn't allowed to stop that.
      event.preventDefault();
      row.scrollLeft += event.deltaY;
    };
    row.addEventListener("wheel", scroll, { passive: false });
    return () => row.removeEventListener("wheel", scroll);
  }, []);
  return (
    <div
      ref={ref}
      className="-mx-3 flex scrollbar-thin items-center gap-1.5 overflow-x-auto px-3 py-0.5"
    >
      {children}
    </div>
  );
}
