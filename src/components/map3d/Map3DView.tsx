"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  changeMapSave,
  createMapSave,
  removeMapSave,
} from "@/app/maps/3d/actions";
import { FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import {
  CLOSE,
  DELETE,
  FOLDER,
  FULLSCREEN,
  FULLSCREEN_EXIT,
  GROUPS,
  HOME_PIN,
  RECORD,
  STOP,
  TUNE,
  WARNING,
} from "@/components/ui/icons";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import { button, chip, ICON_BUTTON } from "@/components/ui/styles";
import { useConfirm } from "@/components/ui/use-confirm";
import {
  countPlaced,
  GRENADES,
  isInstant,
  isRound,
  overLimit,
  parseLayout,
  stanceOfEnemy,
  STRUCTURES,
  type Person,
  type Placed,
  type ToBrowser,
} from "@/lib/map3d/field";
import type { MapManifest } from "@/lib/map3d/manifest";
import {
  packRecording,
  parseRecording,
  unpackRecording,
  type Recording,
} from "@/lib/map3d/recording";
import { CLAN_ROOM } from "@/lib/map3d/rooms";
import type { NewSave, SaveInfo } from "@/lib/map3d/saves";
import {
  gameCoordinates,
  MODES,
  showsEnemyView,
  toggleEnemyView,
  type MapSettings,
  type Mode,
} from "@/lib/map3d/settings";
import { GUN } from "@/lib/map3d/weapons";
import { pluralRu } from "@/lib/plural";
import { useMediaQuery } from "@/lib/use-media-query";
import type { WeaponState } from "./arsenal";
import type { Hud, MapEngine, SceneState } from "./engine";
import { LiveConnection, type LiveStatus } from "./live";
import { MapSettingsSheet } from "./MapSettingsSheet";
import { SavesSheet } from "./SavesSheet";
import {
  formatTime,
  PANEL,
  ReplayBar,
  RulerPanel,
  ScrollRow,
  SightPanel,
} from "./ScenePanels";
import {
  createHudStore,
  ownPlaced,
  readMapSettings,
  saveMapSettings,
  useHud,
  type HudStore,
} from "./stores";
import type { WheelView } from "./tool-wheel";
import { ToolWheelView } from "./ToolWheelView";
import { colourOf, keyOf, type Tool } from "./tools";
import { TouchControls } from "./TouchControls";
import { WeaponOverlay } from "./WeaponOverlay";

export type RoomOption = { id: string; label: string };

const NOTICE_MS = 3200;
const NO_SCENE: SceneState = {
  ruler: null,
  sight: null,
  lead: null,
  watched: null,
};

const MODE_HINTS: Record<Mode, { mouse: string; touch: string }> = {
  top: {
    mouse:
      "Тяните карту мышью, колесо — масштаб, Q и E — поворот. Двойной клик — встать туда и пойти. C — постройки, G — гранаты, B — враги, зажатая правая кнопка на объекте — действия с ним.",
    touch: "Тяните одним пальцем, двумя — масштаб и поворот.",
  },
  fly: {
    mouse:
      "WASD — лететь, Space и Q — вверх и вниз, Shift — быстрее. C — постройки, G — гранаты, B — враги, зажатая правая кнопка на объекте — действия, зажатый Alt — курсор.",
    touch: "Слева — движение, по экрану — обзор.",
  },
  walk: {
    mouse:
      "WASD — идти, Shift — бег, Space — прыжок, уступ или лестница, Ctrl — присед, Z — лечь, F — трос, H — вид со стороны. 4 — граната, 5 — автомат, 6 — подствольник, G — бросить сразу, зажатая — выбор. C — постройки, B — враги, зажатая правая кнопка на объекте — действия, Tab — метка, зажатый Alt — курсор.",
    touch: "Слева — движение, по экрану — обзор.",
  },
};

function switchEnemyView(mode: Mode) {
  const { enemyView } = readMapSettings();
  saveMapSettings({ enemyView: toggleEnemyView(enemyView, mode) });
}

/** On the whole screen Ctrl+W can go to the map instead of closing the tab. Not in all browsers. */
function keepShortcuts() {
  const { keyboard } = navigator as Navigator & {
    keyboard?: { lock?: (codes: string[]) => Promise<void> };
  };
  keyboard?.lock?.(["KeyW", "KeyT", "KeyN"]).catch(() => {});
}

const STANCE_LABELS = { stand: "", crouch: "присед", prone: "лёжа" };

const percent = (part: number, whole: number) =>
  Math.round((part / Math.max(whole, 1)) * 100);

function describeTool(tool: Tool, mode: Mode, placed: readonly Placed[]) {
  const structure = STRUCTURES.find(({ id }) => id === tool);
  if (structure) {
    const { label, limit } = structure;
    const count = countPlaced(placed, structure.id);
    const turn = mode === "top" ? "R — повернуть" : "R или колесо — повернуть";
    if (stanceOfEnemy(structure.id)) {
      return `${label}: врагов ${count} из ${limit}. ${turn}. Стреляет по всему, что видит. O и клик по врагу — его обзор, I — скрыть обзор врагов`;
    }
    return `${label}: ${count}${limit === null ? "" : ` из ${limit}`}. ${turn}. В игре может ставиться иначе`;
  }
  const grenade = GRENADES.find(({ id }) => id === tool);
  if (grenade) {
    const { id, label, radius, seconds, target } = grenade;
    const time = isInstant(id) ? "мгновенно" : `${seconds} с`;
    const about = `${isRound(id) ? label : `«${label}»`}: радиус ${radius} м, ${time}, цель — ${target.toLowerCase()}`;
    if (mode !== "walk") return about;
    return isRound(id)
      ? `${about}. Левая кнопка — выстрел, правая — прицелиться, G — другой заряд, 6 — убрать`
      : `${about}. Зажмите левую кнопку, чтобы прицелиться, отпустите — бросок, 4 — убрать`;
  }
  switch (tool) {
    case "gun":
      return `${GUN.label}: левая кнопка — огонь, правая — прицелиться, R — перезарядить, T — прицелы, колесо — кратность, 5 — убрать`;
    case "stand":
      return "Нажмите, где встать";
    case "ping":
      return "Нажмите, что показать остальным";
    case "ruler":
      return "Нажмите, откуда стреляют, а потом цель. Покажу расстояние и есть ли прострел";
    case "sight":
      return "Нажмите на позицию: подсвечу всё, что с неё видно. На врага — что видит он";
    case "remove":
      return "Нажмите на постройку или врага, чтобы убрать";
  }
}

function HudPanel({
  store,
  manifest,
  mode,
}: {
  store: HudStore;
  manifest: MapManifest;
  mode: Mode;
}) {
  const hud = useHud(store);
  if (!hud) return null;
  const [x, y, z] = gameCoordinates(hud.at, manifest.gameOrigin);
  const stance = STANCE_LABELS[hud.stance];
  return (
    <div
      className={`${PANEL} pointer-events-none flex flex-col px-3 py-2 font-mono text-label-medium`}
    >
      <span title="Как в игре">
        {mode === "top" ? `X ${x}  Z ${z}` : `X ${x}  Y ${y}  Z ${z}`}
      </span>
      {mode === "walk" && (
        <span>
          {hud.speed.toFixed(1).replace(".", ",")} м/с
          {stance && ` · ${stance}`}
        </span>
      )}
      <span className="text-on-surface-variant">
        {hud.framesPerSecond} к/с
        {hud.pending > 0 && ` · детали: ещё ${hud.pending}`}
      </span>
    </div>
  );
}

const GRIP_HINTS: Record<NonNullable<Hud["grip"]>, string> = {
  rope: "F или Space — отпустить трос",
  hang: "Space — залезть или прыгнуть назад, A и D — вдоль уступа, S — отпустить",
  ladder: "W и S — вверх и вниз, Space — отпустить лестницу",
};

/** While the map comes, and while there is no floor to stand on yet. */
function Progress({ store }: { store: HudStore }) {
  const hud = useHud(store);
  const isLoading = !hud || hud.loaded < hud.total;
  if (!isLoading && !hud.isWaiting && !hud.grip) return null;
  const share = hud ? percent(hud.loaded, hud.total) : 0;
  return (
    <div
      role="status"
      className={`${PANEL} pointer-events-none px-3 py-2 text-label-large`}
    >
      {hud?.isWaiting
        ? "Карта под ногами загружается — ходить пока нельзя"
        : hud?.grip
          ? GRIP_HINTS[hud.grip]
          : hud
            ? `Загружаю карту: ${share}%`
            : "Загружаю карту…"}
    </div>
  );
}

/** The button that records, with the time while it does. */
function RecordButton({
  store,
  isRecording,
  disabled,
  onClick,
}: {
  store: HudStore;
  isRecording: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const seconds = useHud(store)?.recorded ?? 0;
  const label = isRecording ? "Закончить запись" : "Записать манёвр";
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={
        isRecording
          ? "flex h-10 cursor-pointer items-center gap-1 rounded-full border-0 bg-error-container state-layer px-2 font-mono text-label-medium text-on-error-container"
          : `${ICON_BUTTON} size-10`
      }
    >
      <Icon path={isRecording ? STOP : RECORD} />
      {isRecording && formatTime(seconds)}
    </button>
  );
}

function useEngine({
  manifest,
  me,
  roomRef,
  onNotice,
  onRecorded,
}: {
  manifest: MapManifest;
  me: string;
  roomRef: RefObject<string | null>;
  onNotice: (text: string) => void;
  /** Must stay the same function: another one starts the map anew. */
  onRecorded: (recording: Recording) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const [hud] = useState(createHudStore);
  const [parts, setParts] = useState<{
    engine: MapEngine;
    live: LiveConnection;
  } | null>(null);
  const [mode, setMode] = useState<Mode>("top");
  const [tool, setTool] = useState<Tool | null>(null);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [isLocked, setIsLocked] = useState(false);
  const [isCursorLent, setIsCursorLent] = useState(false);
  const [wheel, setWheel] = useState<WheelView | null>(null);
  const [scene, setScene] = useState<SceneState>(NO_SCENE);
  const [weapon, setWeapon] = useState<WeaponState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [status, setStatus] = useState<LiveStatus>("off");
  const [people, setPeople] = useState<Person[]>([]);

  useEffect(() => {
    let isGone = false;
    let engine: MapEngine | null = null;
    let live: LiveConnection | null = null;
    let shownMode: Mode = "top";

    function handleMessage(message: ToBrowser) {
      engine?.receive(message);
      if (message.t === "welcome") {
        setPeople(message.people.filter(({ id }) => id !== message.you));
      } else if (message.t === "join") {
        setPeople((all) => [...all, message.person]);
      } else if (message.t === "leave") {
        setPeople((all) => all.filter(({ id }) => id !== message.id));
      }
    }

    async function start() {
      const { MapEngine } = await import("./engine");
      if (isGone || !canvasRef.current || !labelsRef.current) return;
      const connection = new LiveConnection(handleMessage, (next) => {
        if (!isGone) setStatus(next);
      });
      live = connection;
      engine = new MapEngine(
        canvasRef.current,
        labelsRef.current,
        manifest,
        readMapSettings(),
        {
          onHud: hud.set,
          onPlaced(next) {
            setPlaced(next);
            // What stands in a common room isn't the player's own.
            if (!roomRef.current) ownPlaced.save(next);
          },
          onNotice,
          onTool: setTool,
          onMode(next) {
            shownMode = next;
            setMode(next);
          },
          onEnemyView: () => switchEnemyView(shownMode),
          onLock(isLocked, isLent) {
            setIsLocked(isLocked);
            setIsCursorLent(isLent);
          },
          onWheel: setWheel,
          onScene: setScene,
          onWeapon: setWeapon,
          onScope: (scope) => saveMapSettings({ scope }),
          onRecorded,
          onLoadError(code) {
            setProblem(
              code === -1
                ? "Видеокарта сбросила карту. Обновите страницу или выберите лёгкое качество."
                : code === 401
                  ? "Вход устарел. Обновите страницу."
                  : "Часть карты не загрузилась. Пробую ещё раз.",
            );
          },
          send: (message) =>
            roomRef.current !== null && connection.send(message),
        },
        me,
      );
      if (!roomRef.current) engine.showPlaced(ownPlaced.get());
      await engine.start();
      if (isGone) return;
      setParts({ engine, live });
      if (roomRef.current) live.join(roomRef.current);
    }

    start().catch((error) => {
      console.error("Could not start the 3D map:", error);
      if (!isGone) {
        setProblem(
          "Не удалось запустить 3D-карту. Нужен браузер с WebGL 2 и связь с сайтом.",
        );
      }
    });
    return () => {
      isGone = true;
      live?.leave();
      engine?.dispose();
    };
  }, [manifest, me, roomRef, hud, onNotice, onRecorded]);

  return {
    canvasRef,
    labelsRef,
    hud,
    engine: parts?.engine ?? null,
    live: parts?.live ?? null,
    mode,
    tool,
    placed,
    isLocked,
    isCursorLent,
    wheel,
    scene,
    weapon,
    problem,
    status,
    people,
    clearPeople: () => setPeople([]),
  };
}

/** A recording that is open, and what it is saved as. */
type OpenRecording = { recording: Recording; save: SaveInfo | null };

export type Map3DViewProps = {
  manifest: MapManifest;
  rooms: RoomOption[];
  settings: MapSettings;
  /** Which room the player is in. It outlives a change of quality. */
  roomRef: RefObject<string | null>;
  /** The same, for what is on the screen. */
  room: string | null;
  onRoom: (room: string | null) => void;
  /** Gets a way to go to a room from outside the map. */
  enterRef: RefObject<((room: string) => void) | null>;
  /** How many wait in the lobbies, and where to let them in. */
  waiting: number;
  lobby: ReactNode;
  me: string;
  /** Null without a database. */
  saves: SaveInfo[] | null;
  /** May save plans and recordings, and open plans for everyone. */
  canEdit: boolean;
  /** Somebody from outside: nothing of the clan's is shown to them. */
  isGuest?: boolean;
};

export function Map3DView({
  manifest,
  rooms,
  settings,
  roomRef,
  room,
  onRoom: setRoom,
  enterRef,
  waiting,
  lobby,
  me,
  saves: initialSaves,
  canEdit,
  isGuest,
}: Map3DViewProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const [cut, setCut] = useState<number | null>(null);
  const [panel, setPanel] = useState<"people" | "settings" | "saves" | null>(
    null,
  );
  const [ask, confirmDialog] = useConfirm();
  const [saves, setSaves] = useState(initialSaves);
  const [isBusy, setIsBusy] = useState(false);
  const [openPlan, setOpenPlan] = useState<SaveInfo | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [replay, setReplay] = useState<OpenRecording | null>(null);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isTouch = useMediaQuery("(pointer: coarse)", false);
  const [unfolded, setUnfolded] = useState<"ruler" | "sight" | null>(null);
  const foldOf = (id: "ruler" | "sight") =>
    isTouch
      ? {
          isOpen: unfolded === id,
          onToggle: () => setUnfolded(unfolded === id ? null : id),
        }
      : undefined;
  const [showNotice] = useState(() => (text: string) => setNotice({ text }));
  const [showRecorded] = useState(() => (recording: Recording) => {
    setIsRecording(false);
    setReplay({ recording, save: null });
  });
  const {
    canvasRef,
    labelsRef,
    hud,
    engine,
    live,
    mode,
    tool,
    placed,
    isLocked,
    isCursorLent,
    wheel,
    scene,
    weapon,
    problem,
    status,
    people,
    clearPeople,
  } = useEngine({
    manifest,
    me,
    roomRef,
    onNotice: showNotice,
    onRecorded: showRecorded,
  });

  useEffect(() => {
    engine?.applySettings(settings);
  }, [engine, settings]);

  useEffect(() => {
    if (!engine || !replay) return;
    engine.openReplay(replay.recording);
    return () => engine.closeReplay();
    // Saving it doesn't start it again.
  }, [engine, replay?.recording]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const follow = () =>
      setIsFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", follow);
    return () => document.removeEventListener("fullscreenchange", follow);
  }, []);

  function changeMode(next: Mode) {
    engine?.setMode(next);
  }

  function pick(next: Tool) {
    engine?.setTool(tool === next ? null : next);
  }

  function toggleRecording() {
    if (!engine) return;
    if (isRecording) {
      engine.stopRecording();
      return;
    }
    setReplay(null);
    engine.startRecording();
    setIsRecording(true);
  }

  async function closeReplay() {
    const isLost = replay && !replay.save && canEdit && saves;
    if (isLost && !(await ask("Закрыть запись, не сохраняя?", "Закрыть"))) {
      return;
    }
    setReplay(null);
  }

  async function clearPlaced() {
    const count = `${placed.length} ${pluralRu(placed.length, ["объект", "объекта", "объектов"])}`;
    if (await ask(`Убрать ${count}?`, "Убрать")) engine?.clearPlaced();
  }

  function openReplay(recording: Recording, save: SaveInfo) {
    setReplaySpeed(1);
    setReplay({ recording, save });
  }

  /** One request at a time, and in plain words if it failed. */
  async function run(action: () => Promise<string | null>, failure: string) {
    setIsBusy(true);
    try {
      const done = await action();
      if (done) showNotice(done);
    } catch (error) {
      console.error(failure, error);
      showNotice(failure);
    }
    setIsBusy(false);
  }

  function keepSave(save: SaveInfo) {
    setSaves((all) => [
      save,
      ...(all ?? []).filter(({ id }) => id !== save.id),
    ]);
  }

  const NOT_SAVED = "Не удалось сохранить. Проверьте связь и доступ к картам";

  const create = (save: NewSave, onDone: (info: SaveInfo) => void) =>
    run(async () => {
      const info = await createMapSave(save);
      if (!info) return NOT_SAVED;
      keepSave(info);
      onDone(info);
      return `Сохранено: «${info.name}»`;
    }, NOT_SAVED);

  function savePlan(name: string) {
    if (!engine) return;
    const data = engine.getLayout(name);
    void create({ kind: "plan", name, data }, setOpenPlan);
  }

  function updatePlan() {
    if (!engine || !openPlan) return;
    const { id, name, version } = openPlan;
    const save = { kind: "plan", name, data: engine.getLayout(name) };
    void run(async () => {
      const info = await changeMapSave(id, save, version);
      if (!info) {
        return "План уже изменил кто-то другой. Откройте его заново или сохраните свой как новый";
      }
      keepSave(info);
      setOpenPlan(info);
      return `План «${info.name}» обновлён`;
    }, NOT_SAVED);
  }

  function saveRecording(name: string) {
    if (!replay) return;
    const data = packRecording(replay.recording);
    void create({ kind: "recording", name, data }, (save) => {
      setReplay({ ...replay, save });
      setPanel(null);
    });
  }

  async function openSave(save: SaveInfo) {
    if (!engine) return;
    const isPlan = save.kind === "plan";
    if (isPlan && placed.length > 0 && openPlan?.id !== save.id) {
      const text = `План «${save.name}» заменит всё, что стоит на карте${room ? " у всех в комнате" : ""}. Открыть?`;
      if (!(await ask(text, "Открыть"))) return;
    }
    const failure = "Не удалось открыть. Проверьте связь с сайтом";
    void run(async () => {
      const res = await fetch(`/api/map3d/saves/${save.id}`);
      if (!res.ok) throw new Error(`The site answered ${res.status}`);
      const data: unknown = await res.json();
      if (isPlan) {
        const layout = parseLayout(data);
        if (!layout) return failure;
        setReplay(null);
        engine.loadLayout(layout);
        setOpenPlan(save);
      } else {
        const recording = parseRecording(data);
        if (!recording) return failure;
        if (isRecording) return "Сначала закончите свою запись";
        openReplay(unpackRecording(recording), save);
      }
      setPanel(null);
      return null;
    }, failure);
  }

  function deleteSave({ id }: SaveInfo) {
    const failure = "Не удалось удалить. Проверьте связь и доступ к картам";
    void run(async () => {
      if (!(await removeMapSave(id))) return failure;
      setSaves((all) => all && all.filter((save) => save.id !== id));
      if (openPlan?.id === id) setOpenPlan(null);
      return null;
    }, failure);
  }

  function changeRoom(next: string | null) {
    if (!engine || !live) return;
    setRoom(next);
    clearPeople();
    engine.receive(null);
    if (next) {
      // Set before joining: what comes from the room must not be saved as one's own.
      roomRef.current = next;
      live.join(next);
    } else {
      live.leave();
      roomRef.current = null;
      engine.showPlaced(ownPlaced.get());
    }
  }

  useEffect(() => {
    enterRef.current = (next) => {
      if (next !== roomRef.current) changeRoom(next);
      setPanel("people");
    };
    return () => {
      enterRef.current = null;
    };
  });

  function changeCut(height: number | null) {
    setCut(height);
    engine?.setCut(height);
  }

  function toggleFullscreen() {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : frameRef.current?.requestFullscreen?.();
    // An iPhone has no such thing for a page.
    if (!change) showNotice("Этот браузер не умеет на весь экран");
    else {
      change
        .then(() => document.fullscreenElement && keepShortcuts())
        .catch(() => showNotice("Не удалось развернуть на весь экран"));
    }
  }

  const { lead, watched } = scene;
  const isFollowing = watched?.kind === "lead";
  const isLooking = (mode === "fly" || mode === "walk") && !watched;
  const viewMetres = settings.viewMetres[settings.viewStep];
  const range = engine?.cutRange;
  const extra = overLimit(placed);
  /** The wheels have these, but there are none on a touch screen. What is chosen always shows. */
  const isInRow = (id: Tool) => isTouch || tool === id;
  const hasWeapons = mode === "walk" && !isTouch && !replay;
  const isRoundOut =
    tool !== null && GRENADES.some(({ id }) => id === tool && isRound(id));
  const toolButton = (id: Tool, label: string, detail?: string) => {
    const key = keyOf(id);
    return (
      <button
        key={id}
        type="button"
        aria-pressed={tool === id}
        disabled={!engine}
        onClick={() => pick(id)}
        className={chip(tool === id)}
      >
        {key && !isTouch && (
          <span className="font-mono text-label-medium opacity-60">{key}</span>
        )}
        {label}
        {detail && (
          <span className="font-mono text-label-medium">{detail}</span>
        )}
      </button>
    );
  };

  return (
    <div
      ref={frameRef}
      className="relative min-h-[max(28rem,62dvh)] flex-1 overflow-hidden rounded-md bg-[#a9b4bd]"
    >
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="3D-карта"
          className="absolute inset-0 size-full touch-none outline-none"
        />
      </div>
      <div
        ref={labelsRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      />
      {weapon && <WeaponOverlay weapon={weapon} />}
      {isLocked && !weapon?.isAimed && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-white shadow-[0_0_0_1.5px_rgb(0_0_0/0.6)]"
        />
      )}

      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <div
            className={`${PANEL} pointer-events-auto max-w-full rounded-full! ${watched ? "hidden" : ""}`}
          >
            <SegmentedButton
              label="Как смотреть"
              options={MODES.map(({ id, label }, index) => ({
                value: id,
                title: label,
                label: isTouch ? (
                  label
                ) : (
                  <span>
                    <span className="mr-1.5 font-mono text-label-medium opacity-60">
                      {index + 1}
                    </span>
                    {label}
                  </span>
                ),
              }))}
              value={mode}
              disabled={!engine}
              onChange={changeMode}
            />
          </div>
          <HudPanel store={hud} manifest={manifest} mode={mode} />
          {!problem && <Progress store={hud} />}
          {problem && (
            <p
              role="alert"
              className="max-w-80 rounded-md bg-error-container px-3 py-2 text-body-medium text-on-error-container"
            >
              {problem}
            </p>
          )}
          {scene.ruler && !(isTouch && unfolded === "sight" && scene.sight) && (
            <RulerPanel
              report={scene.ruler}
              viewMetres={viewMetres}
              fold={foldOf("ruler")}
              onClose={isFollowing ? undefined : () => engine?.clearRuler()}
            />
          )}
          {scene.sight &&
            !isFollowing &&
            !(isTouch && unfolded === "ruler" && scene.ruler) && (
              <SightPanel
                fold={foldOf("sight")}
                stance={scene.sight.stance}
                isEnemy={scene.sight.isEnemy}
                metres={Math.min(viewMetres, 300)}
                onStance={(stance) => engine?.look(stance)}
                onHere={() => {
                  engine?.clearSight();
                  engine?.look(scene.sight!.stance);
                }}
                onClose={() => engine?.clearSight()}
              />
            )}
        </div>
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div
            className={`${PANEL} flex rounded-full! p-1 max-medium:flex-col`}
          >
            <button
              type="button"
              aria-expanded={panel === "people"}
              title="Вместе на карте"
              aria-label="Вместе на карте"
              disabled={!engine}
              onClick={() => setPanel(panel === "people" ? null : "people")}
              className={`${ICON_BUTTON} relative size-10 ${status === "on" ? "text-primary" : ""}`}
            >
              <Icon path={GROUPS} />
              {status === "on" && (
                <span className="absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 font-mono text-label-small text-on-primary">
                  {people.length + 1}
                </span>
              )}
              {waiting > 0 && (
                <span
                  title={`Ждут в лобби: ${waiting}`}
                  className="absolute right-0.5 bottom-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-error px-1 font-mono text-label-small text-on-error"
                >
                  {waiting}
                </span>
              )}
            </button>
            {!isGuest && (
              <button
                type="button"
                title="Планы и записи"
                aria-label="Планы и записи"
                disabled={!engine}
                onClick={() => setPanel("saves")}
                className={`${ICON_BUTTON} size-10`}
              >
                <Icon path={FOLDER} />
              </button>
            )}
            {!replay && (
              <RecordButton
                store={hud}
                isRecording={isRecording}
                disabled={!engine}
                onClick={toggleRecording}
              />
            )}
            {mode !== "fly" && (
              <button
                type="button"
                title={mode === "top" ? "Показать всю карту" : "В центр карты"}
                aria-label={
                  mode === "top" ? "Показать всю карту" : "В центр карты"
                }
                disabled={!engine}
                onClick={() => engine?.goHome()}
                className={`${ICON_BUTTON} size-10`}
              >
                <Icon path={HOME_PIN} />
              </button>
            )}
            <button
              type="button"
              title="Настройки 3D-карты"
              aria-label="Настройки 3D-карты"
              onClick={() => setPanel("settings")}
              className={`${ICON_BUTTON} size-10`}
            >
              <Icon path={TUNE} />
            </button>
            <button
              type="button"
              title={isFullscreen ? "Свернуть" : "На весь экран"}
              aria-label={isFullscreen ? "Свернуть" : "На весь экран"}
              onClick={toggleFullscreen}
              className={`${ICON_BUTTON} size-10`}
            >
              <Icon path={isFullscreen ? FULLSCREEN_EXIT : FULLSCREEN} />
            </button>
          </div>
          {panel === "people" && (
            <PeoplePanel
              rooms={rooms}
              room={room}
              lobby={lobby}
              status={status}
              people={people}
              lead={lead}
              canLead={
                !isGuest && (canEdit || (room !== null && room !== CLAN_ROOM))
              }
              onLead={() => engine?.toggleLead()}
              onRoom={changeRoom}
              onGoTo={(id) => engine?.goTo(id)}
              onClose={() => setPanel(null)}
            />
          )}
        </div>
      </div>

      {isTouch && engine && isLooking && (
        <TouchControls
          key={mode}
          engine={engine}
          isFlying={mode === "fly"}
          isRaised={replay !== null}
          hasTool={tool !== null}
        />
      )}

      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-2">
        {notice && (
          <p
            role="status"
            className="rounded-sm bg-inverse-surface px-4 py-2 text-body-medium text-inverse-on-surface shadow-level3"
          >
            {notice.text}
          </p>
        )}
        {isLooking && !isLocked && !isTouch && engine && (
          <button
            type="button"
            onClick={() => engine.lock()}
            className={`${button("filled")} pointer-events-auto shadow-level3`}
          >
            {isCursorLent
              ? "Отпустите Alt, чтобы управлять"
              : "Нажмите на карту, чтобы управлять"}
          </button>
        )}
        {lead && (lead.isMe || !watched) && (
          <p
            className={`${PANEL} pointer-events-auto flex max-w-full items-center gap-2 rounded-full! py-1 pr-1 pl-4 text-body-medium`}
          >
            <span className="truncate">
              {lead.isMe
                ? "Вы ведёте: все смотрят вашей камерой"
                : `Ведёт ${lead.name}`}
            </span>
            <button
              type="button"
              onClick={() =>
                lead.isMe
                  ? engine?.toggleLead()
                  : engine?.watch({ kind: "lead" })
              }
              className={button("tonal", "small")}
            >
              {lead.isMe ? "Закончить" : "Смотреть"}
            </button>
          </p>
        )}
        {watched && (
          <p
            className={`${PANEL} pointer-events-auto flex max-w-full items-center gap-2 rounded-full! py-1 pr-1 pl-4 text-body-medium`}
          >
            <span className="truncate">
              {isFollowing
                ? `Вы смотрите камерой ведущего: ${lead?.name ?? ""}`
                : `Глазами: ${replay?.recording.tracks[watched.index]?.name ?? ""}`}
            </span>
            <button
              type="button"
              onClick={() => engine?.watch(null)}
              className={button("tonal", "small")}
            >
              Своя камера
            </button>
          </p>
        )}
        {mode === "top" && range && !watched && (
          <div
            className={`${PANEL} pointer-events-auto flex max-w-full items-center gap-3 px-3 py-1.5`}
          >
            <FilterChip
              isSelected={cut !== null}
              onClick={() =>
                changeCut(
                  cut === null
                    ? Math.round(range.min * 0.2 + range.max * 0.8 - 40)
                    : null,
                )
              }
            >
              Срез по высоте
            </FilterChip>
            {cut !== null && (
              <label className="flex min-w-0 items-center gap-2 text-label-medium">
                <input
                  type="range"
                  aria-label="Высота среза"
                  min={range.min}
                  max={range.max}
                  step={0.5}
                  value={cut}
                  onChange={(event) => changeCut(Number(event.target.value))}
                  className="w-40 min-w-0 cursor-pointer accent-primary medium:w-72"
                />
                <span className="w-14 flex-none font-mono">
                  Y {Math.floor(cut + manifest.gameOrigin[1])}
                </span>
              </label>
            )}
          </div>
        )}
        {replay && engine && (
          <ReplayBar
            engine={engine}
            store={hud}
            name={replay.save?.name ?? "Новая запись"}
            recording={replay.recording}
            speed={replaySpeed}
            watched={watched}
            onSpeed={(speed) => {
              setReplaySpeed(speed);
              engine.setReplaySpeed(speed);
            }}
            onSave={
              canEdit && saves && !replay.save
                ? () => setPanel("saves")
                : undefined
            }
            onClose={closeReplay}
          />
        )}
        <div
          className={`${PANEL} pointer-events-auto flex max-w-full flex-col gap-1.5 px-3 py-2 ${watched || (replay && isTouch && isLooking) ? "hidden" : ""}`}
        >
          <p className="text-body-small text-on-surface-variant max-medium:line-clamp-2">
            {tool
              ? describeTool(tool, mode, placed)
              : MODE_HINTS[mode][isTouch ? "touch" : "mouse"]}
          </p>
          {extra.length > 0 && !replay && (
            <p className="flex items-center gap-1.5 text-body-small text-warning">
              <Icon path={WARNING} size={16} />
              Больше, чем можно в игре:{" "}
              {extra
                .map(({ short, count, limit }) => `${short} ${count}/${limit}`)
                .join(", ")}
            </p>
          )}
          <ScrollRow>
            {mode === "top" && toolButton("stand", "Встать сюда")}
            {toolButton("ping", "Метка")}
            {toolButton("ruler", "Линейка")}
            {toolButton("sight", "Обзор")}
            {placed.some(({ kind }) => stanceOfEnemy(kind)) && (
              <button
                type="button"
                aria-pressed={showsEnemyView(settings.enemyView, mode)}
                title="Показать или скрыть, что видят враги"
                onClick={() => switchEnemyView(mode)}
                className={chip(showsEnemyView(settings.enemyView, mode))}
              >
                {!isTouch && (
                  <span className="font-mono text-label-medium opacity-60">
                    I
                  </span>
                )}
                Обзор врагов
              </button>
            )}
            {!replay && (
              <>
                {STRUCTURES.filter(({ id }) => isInRow(id)).map(
                  ({ id, short, limit }) =>
                    toolButton(
                      id,
                      short,
                      limit === null
                        ? undefined
                        : `${countPlaced(placed, id)}/${limit}`,
                    ),
                )}
                {hasWeapons && toolButton("gun", GUN.label)}
                {hasWeapons && !isRoundOut && toolButton("vog", "Подствольник")}
                {GRENADES.filter(({ id }) =>
                  isRound(id) ? tool === id : isInRow(id),
                ).map(({ id, label }) => toolButton(id, label))}
                {placed.length > 0 && toolButton("remove", "Убрать")}
                {placed.length > 0 && (
                  <button
                    type="button"
                    onClick={clearPlaced}
                    className={chip(false)}
                  >
                    <Icon path={DELETE} size={18} />
                    Убрать все
                  </button>
                )}
              </>
            )}
          </ScrollRow>
        </div>
      </div>

      {wheel && <ToolWheelView view={wheel} placed={placed} />}
      {confirmDialog}

      {panel === "saves" && (
        <SavesSheet
          saves={saves}
          canEdit={canEdit}
          isBusy={isBusy}
          hasLayout={placed.length > 0}
          openPlan={openPlan}
          hasNewRecording={replay !== null && !replay.save}
          onSavePlan={savePlan}
          onUpdatePlan={updatePlan}
          onSaveRecording={saveRecording}
          onOpen={openSave}
          onDelete={deleteSave}
          onClose={() => setPanel(null)}
        />
      )}

      {panel === "settings" && (
        <MapSettingsSheet
          settings={settings}
          onChange={saveMapSettings}
          onClose={() => setPanel(null)}
        />
      )}
    </div>
  );
}

const STATUS_TEXT: Record<LiveStatus, string> = {
  off: "Сейчас вас никто не видит, а постройки и враги хранятся только в этом браузере.",
  connecting: "Подключаюсь…",
  on: "Вас видят. Постройки, враги, гранаты и метки общие.",
  lost: "Нет связи с остальными, пробую снова…",
};

function PeoplePanel({
  rooms,
  room,
  lobby,
  status,
  people,
  lead,
  canLead,
  onLead,
  onRoom,
  onGoTo,
  onClose,
}: {
  rooms: RoomOption[];
  room: string | null;
  lobby: ReactNode;
  status: LiveStatus;
  people: Person[];
  lead: SceneState["lead"];
  canLead: boolean;
  onLead: () => void;
  onRoom: (room: string | null) => void;
  onGoTo: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <section
      aria-label="Вместе на карте"
      className={`${PANEL} flex max-h-[50dvh] w-72 max-w-[calc(100vw-56px)] flex-col gap-3 overflow-y-auto p-3`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-title-small">Вместе на карте</h2>
        <button
          type="button"
          aria-label="Закрыть"
          onClick={onClose}
          className={`${ICON_BUTTON} size-8`}
        >
          <Icon path={CLOSE} size={20} />
        </button>
      </div>
      {lobby}
      <div className="flex flex-wrap gap-2">
        <FilterChip isSelected={room === null} onClick={() => onRoom(null)}>
          Один
        </FilterChip>
        {rooms.map(({ id, label }) => (
          <FilterChip
            key={id}
            isSelected={room === id}
            onClick={() => onRoom(id)}
          >
            {label}
          </FilterChip>
        ))}
      </div>
      <p className="text-body-small text-pretty text-on-surface-variant">
        {STATUS_TEXT[status]}
      </p>
      {status === "on" && canLead && (
        <button
          type="button"
          onClick={onLead}
          className={`${button(lead?.isMe ? "outlined" : "tonal", "small")} self-start`}
        >
          {lead?.isMe ? "Закончить показ" : "Вести: все смотрят моей камерой"}
        </button>
      )}
      {status === "on" && people.length === 0 && (
        <p className="text-body-medium">Здесь пока только вы.</p>
      )}
      {people.length > 0 && (
        <ul className="m-0 flex list-none flex-col p-0">
          {people.map(({ id, name, number }) => (
            <li key={id} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-3 flex-none rounded-full"
                style={{ background: colourOf(number) }}
              />
              <span className="min-w-0 flex-1 truncate text-body-medium">
                {name}
              </span>
              <button
                type="button"
                onClick={() => onGoTo(id)}
                className={button("text", "small")}
              >
                К игроку
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
