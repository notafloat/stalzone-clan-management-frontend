import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  Ray,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Camera,
  type Object3D,
} from "three";
import {
  effectOf,
  GRENADES,
  grenadeOf,
  isRound,
  overLimit,
  whyNotPlaced,
  type CameraView,
  type GrenadeKind,
  type Layout,
  type Move,
  type Placed,
  type Pose,
  type Stance,
  type StructureKind,
  type Throw,
  type ToBrowser,
  type ToServer,
  type Vec3,
  stanceOfEnemy,
} from "@/lib/map3d/field";
import type { MapManifest } from "@/lib/map3d/manifest";
import type { Recording } from "@/lib/map3d/recording";
import {
  MODES,
  showsEnemyView,
  speedsOf,
  type MapSettings,
  type Mode,
} from "@/lib/map3d/settings";
import { GUN, type ScopeId } from "@/lib/map3d/weapons";
import { actionsFor, enemyAfter, type Action, type Thing } from "./actions";
import { Arsenal, type WeaponState } from "./arsenal";
import { EffectPass } from "./effect-pass";
import { Effects, type FloorUnder } from "./effects";
import {
  Enemies,
  ENEMY_COLOUR,
  eyesOf,
  metresTo,
  type Target,
} from "./enemies";
import { EnemyViews } from "./enemy-views";
import { isStructureKind, StructureLooks, Structures } from "./gear";
import { originOf, planFlight, ThrowLine } from "./grenades";
import { SKY } from "./materials";
import { Parkour, type Hold } from "./parkour";
import { Figure, ME_COLOUR, People } from "./people";
import { Recorder, type Recorded } from "./recorder";
import { Replay } from "./replay";
import { RopeMarks, ropeInReach, RopeRide, ROPE_COLOUR } from "./ropes";
import { Ruler, type RulerReport } from "./ruler";
import { ShotSound } from "./shot-sound";
import { Sight } from "./sight";
import {
  isAction,
  isScope,
  ToolWheel,
  WHEEL_KEYS,
  WHEELS,
  type Choice,
  type Offer,
  type WheelKind,
  type WheelView,
} from "./tool-wheel";
import type { Tool } from "./tools";
import { Tracers } from "./tracers";
import { HEIGHTS, Walker } from "./walker";
import { castRay, World, type Collider, type Hit } from "./world";

export type Hud = {
  at: Vec3;
  /** Metres per second, on foot. */
  speed: number;
  stance: Pose["stance"];
  isWaiting: boolean;
  /** What the player holds on to. */
  grip: "rope" | "hang" | "ladder" | null;
  loaded: number;
  total: number;
  pending: number;
  framesPerSecond: number;
  heading: number;
  /** Seconds, while a recording is made. */
  recorded: number | null;
  replay: { time: number; isPlaying: boolean } | null;
};

/** Whose camera the player looks through: of the one who leads, or of somebody in a recording. */
export type Watched = { kind: "lead" } | { kind: "track"; index: number };

/** What the page shows about the tools. It changes seldom, unlike the `Hud`. */
export type SceneState = {
  ruler: RulerReport | null;
  sight: { stance: Stance; isEnemy: boolean } | null;
  lead: { name: string; isMe: boolean } | null;
  watched: Watched | null;
};

export type EngineEvents = {
  onHud: (hud: Hud) => void;
  onPlaced: (placed: Placed[]) => void;
  onNotice: (text: string) => void;
  onTool: (tool: Tool | null) => void;
  /** The player wants to see what the enemies see, or no longer. */
  onEnemyView: () => void;
  onMode: (mode: Mode) => void;
  /** `isLent`: the mouse is free only while Alt is held. */
  onLock: (isLocked: boolean, isLent: boolean) => void;
  onWheel: (view: WheelView | null) => void;
  onScene: (scene: SceneState) => void;
  onWeapon: (weapon: WeaponState | null) => void;
  /** The player has put another sight on the gun. */
  onScope: (scope: ScopeId) => void;
  /** A recording is finished, by the player or because it is as long as it may be. */
  onRecorded: (recording: Recording) => void;
  onLoadError: (status: number) => void;
  /** False if nobody else is on the map, and the change is only the player's own. */
  send: (message: ToServer) => boolean;
};

const HUD_EVERY_MS = 200;
const POSE_EVERY_MS = 100;
const HOLD_MS = 250;
/** The view from above only draws while something changes. */
const KEEP_DRAWING_MS = 600;
const REACH_METRES = 60;
/** On foot. The game doesn't say how far it is there. */
const BUILD_METRES = 4;
const TOP_HEIGHT = 400;
const MIN_ZOOM_METRES = 12;
const LOOK_SPEED = 0.0022;
const PING_SECONDS = 9;
const TURN_STEP = Math.PI / 12;
/** With the wheel of actions. */
const BIG_TURN = Math.PI / 4;
const MAX_PITCH = Math.PI / 2 - 0.02;
/** How far one can point, measure and look. */
const FAR_METRES = 600;
const MAX_SIGHT_METRES = 300;
/** Full tiles for a sight on a weak device: only around the one who looks. */
const LIGHT_SIGHT_METRES = 40;
/** Shots and sights are checked again at most this often while the map loads. */
const CHECK_EVERY_MS = 400;
const WATCH_CATCH_UP = 10;
/** Further than this the camera jumps. */
const WATCH_JUMP_METRES = 40;

/** Pressed for less than this, the key for grenades throws one at once. */
const THROW_TAP_MS = 220;
/** Of a jump, before the hands may take hold of anything. */
const GRAB_AFTER_SECONDS = 0.12;
/** Behind the player, for a look at them from outside. */
const BESIDE = { back: 3.2, up: 0.35, side: 0.55 };
/** Lying, the body only turns with the look when that goes further than this. */
const TWIST = { follow: 1.05, roll: 1.75, lookUp: 0.15 };

/** The player themselves, among those the enemies shoot at. */
const ME = "me";
/** Nobody puts an enemy on their own feet. */
const MIN_ENEMY_METRES = 1.2;

const isGrenadeKind = (tool: Tool): tool is GrenadeKind =>
  GRENADES.some(({ id }) => id === tool);
/** What is in the hands of a player on foot. */
const isHeld = (tool: Tool | null): tool is "gun" | GrenadeKind =>
  tool !== null && (tool === "gun" || isGrenadeKind(tool));
const isWeapon = (tool: Tool | null) =>
  tool === "gun" || (isHeld(tool) && isRound(tool));

const HIT_PATH = "M4 4l7 7M30 4l-7 7M4 30l7-7M30 30l-7-7";

/** Short, and unique enough for the things on one map. */
const newId = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

type Ping = { id: string; at: Vector3; by: string; until: number };
type Label = { element: HTMLElement; text: string };
type PlacedLabel = { id: string; at: Vector3; text: string; colour: string };
/** Where the player looked before they followed somebody else's camera. */
type Kept = {
  mode: Mode;
  eye: Vector3;
  yaw: number;
  pitch: number;
  middle: Vector3;
  metres: number;
  topYaw: number;
  cut: number | null;
};

/** Everything that happens on the canvas. The page around it only has the controls. */
export class MapEngine {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly perspective = new PerspectiveCamera(90, 1, 0.06, 2500);
  private readonly fromAbove = new OrthographicCamera(-1, 1, 1, -1, 1, 1000);
  private readonly world: World;
  private readonly walker: Walker;
  private readonly parkour: Parkour;
  private readonly looks = new StructureLooks();
  private readonly structures = new Structures(this.looks);
  private readonly floorUnder: FloorUnder = (point, above, below) => {
    const start = point.clone().setY(point.y + above);
    const down = new Ray(start, new Vector3(0, -1, 0));
    return this.cast(down, above + below)?.point.y ?? null;
  };
  private readonly effects = new Effects(this.floorUnder);
  private readonly effectPass: EffectPass;
  private readonly enemies = new Enemies();
  private readonly enemyViews: EnemyViews;
  /** Whose view the sight shows. */
  private sightEnemy: string | null = null;
  private readonly shotSound = new ShotSound();
  private readonly tracers = new Tracers();
  private readonly arsenal = new Arsenal();
  /** What the keys take out again. */
  private lastGrenade: GrenadeKind = "smoke";
  private lastRound: GrenadeKind = "vog";
  /** The key for grenades is down: soon it opens their wheel. */
  private throwTimer: number | null = null;
  private hurtAt = 0;
  private readonly people = new People();
  private readonly me = new Figure(ME_COLOUR, "#66704a");
  private readonly throwLine = new ThrowLine();
  private readonly ruler = new Ruler();
  private readonly sight: Sight;
  private readonly resizeObserver: ResizeObserver;
  private readonly abort = new AbortController();

  private mode: Mode = "top";
  private tool: Tool | null = null;
  private settings: MapSettings;
  private cut: number | null = null;

  /** Of the free camera. */
  private readonly eye = new Vector3();
  private yaw = 0;
  private pitch = -0.3;
  /** Of the view from above: what is in the middle, and how many metres fit in its height. */
  private readonly middle = new Vector3();
  private metres = 500;
  private topYaw = 0;

  private readonly keys = new Set<string>();
  /** From the stick on a touch screen. */
  private stick = { right: 0, ahead: 0, up: 0, isRunning: false };
  private isJumpAsked = false;
  /** Space went down since the last frame. */
  private isSpacePressed = false;
  /** It took hold of something, so it does nothing more until it is let go. */
  private isSpaceUsed = false;
  private pointer: Vector2 | null = null;
  private readonly fingers = new Map<number, Vector2>();
  private dragged = 0;
  private ghostTurn = 0;
  private readonly toolWheel: ToolWheel;
  /** Ctrl went up, but there may be no room to stand yet. */
  private isGettingUp = false;
  private isCrouchHeld = false;
  /** The right button is down on this. After a moment the wheel of actions opens. */
  private hold: { thing: Thing; timer: number } | null = null;
  /** In hand, to be put elsewhere. */
  private moving: Placed | null = null;
  /** Alt lends the cursor for as long as it's down. */
  private isAltHeld = false;
  /** Alt was let go before the browser had even freed the mouse. */
  private isLockDue = false;
  private isWarnedOfCtrl = false;

  /** Something that stops shots and looks is different now. */
  private isChanged = false;
  private checkedAt = 0;

  private recorder: Recorder | null = null;
  private replay: Replay | null = null;

  private self = { id: "", number: 0 };
  private lead: { id: string; name: string } | null = null;
  private leadView: CameraView | null = null;
  private watched: Watched | null = null;
  private kept: Kept | null = null;
  private hasJustSwitched = false;
  /** While the camera is somebody else's, the player stays where they were. */
  private lastPose: Pose | null = null;
  private viewAt = 0;
  private sentView = "";

  private readonly pings: Ping[] = [];
  private readonly labels = new Map<string, Label>();
  private canLock = true;
  private refusals = 0;
  private isStanding = false;
  private readonly ropeMarks = new RopeMarks();
  private ride: RopeRide | null = null;
  /** An edge or a ladder that the player holds on to. */
  private grip: Hold | null = null;
  /** The press that took hold of it doesn't climb it too. */
  private isJustHeld = false;
  private airTime = 0;
  private isOnBack = false;
  private bodyYaw = 0;
  /** The player sees themselves from outside. */
  private isBeside = false;
  private isWaiting = false;
  private isShared = false;

  private frame = 0;
  private lastTime = 0;
  private drawUntil = 0;
  private hudAt = 0;
  private poseAt = 0;
  private sentPose = "";
  private frames = 0;
  private framesPerSecond = 0;
  private isDisposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly overlay: HTMLElement,
    private readonly manifest: MapManifest,
    settings: MapSettings,
    private readonly events: EngineEvents,
    private readonly name: string,
  ) {
    this.settings = settings;
    this.toolWheel = new ToolWheel(events.onWheel);
    const isLight = settings.quality === "light";
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: !isLight,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, isLight ? 1.25 : 1.75),
    );
    this.effectPass = new EffectPass(!isLight);
    this.world = new World(manifest, this.renderer, isLight);
    this.sight = new Sight(
      this.renderer,
      this.world.uniforms,
      isLight ? 512 : 1024,
    );
    this.enemyViews = new EnemyViews(
      this.renderer,
      this.world.uniforms,
      isLight,
    );
    this.world.isNeeded = (box) => this.isNeeded(box);
    this.world.onChange = () => {
      this.isChanged = true;
      this.redraw();
    };
    this.world.onError = (status) => events.onLoadError(status);
    this.walker = new Walker((box) => this.obstaclesIn(box));
    this.parkour = new Parkour(this.walker, (from, to) =>
      this.isClear(from, to),
    );

    this.scene.background = SKY;
    const sun = new DirectionalLight("#ffffff", 1.6);
    sun.position.set(45, 80, 35);
    this.scene.add(
      new HemisphereLight("#ffffff", "#8a8f94", 1.6),
      sun,
      this.world.group,
      this.structures.group,
      this.effects.group,
      this.ropeMarks.group,
      this.enemyViews.group,
      this.enemies.group,
      this.tracers.group,
      this.people.group,
      this.me.group,
      this.throwLine.mesh,
      this.ruler.group,
    );
    this.effects.onBurst = (thrown) => {
      this.flashScreen(thrown);
      this.blindEnemies(thrown);
      this.blast(thrown);
    };
    this.enemies.onShot = (from, to) => this.showShot(from, to);
    this.arsenal.onShot = (spread, up, side) => this.shoot(spread, up, side);
    this.arsenal.onRound = (kind, up) => {
      this.throwGrenade(kind);
      this.playShot(this.walkerEye());
      this.kick(up, 0);
    };
    this.arsenal.hands.onThrow = (kind) => this.throwGrenade(kind);
    this.arsenal.onState = (state) => events.onWeapon(state);
    this.enemies.onHit = (id) => this.hurt(id);

    this.world.bounds.getCenter(this.middle);
    this.metres = this.world.bounds.max.z - this.world.bounds.min.z;
    this.applySettings(settings);
    this.listen();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement!);
    this.resize();
  }

  /** Fails if the pictures of the map can't be had. */
  async start() {
    await this.world.loadTextures();
    if (this.isDisposed) return;
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.tick);
    void this.effects.prepare(this.renderer, this.scene, this.perspective);
    void this.effectPass.prepare(this.renderer);
    await this.loadLooks();
  }

  /** Nobody waits for the models: until then the structures are plain boxes. */
  private async loadLooks() {
    try {
      await this.looks.load(this.manifest.structures ?? {});
    } catch (error) {
      console.error("The structures have no models:", error);
    }
    if (this.isDisposed) return;
    this.structures.refresh();
    this.replay?.structures.refresh();
    this.isChanged = true;
    this.redraw();
  }

  // --- What the page asks for ---

  setMode(mode: Mode) {
    this.watch(null);
    if (mode === this.mode) return;
    const before = this.mode;
    this.ride = null;
    this.grip = null;
    if (this.tool === "gun") this.setTool(null);
    if (before === "walk") this.eye.copy(this.walkerEye());
    if (before === "top" && mode !== "walk") {
      // From above into the air over the same place.
      const floor = this.floorAt(this.middle);
      this.eye.set(this.middle.x, floor + 45, this.middle.z);
      this.yaw = this.topYaw;
      this.pitch = -0.6;
    }
    this.mode = mode;
    if (mode === "walk" && before === "fly") {
      // Down to the floor right below, in a room too.
      this.standAt(this.eye.clone().setY(this.eye.y - 0.6));
    } else if (mode === "walk" && !this.isStanding) {
      this.standAt(this.middle);
    }
    if (mode === "top") {
      this.unlock();
      this.middle.copy(before === "walk" ? this.walker.position : this.eye);
      this.topYaw = this.yaw;
      this.metres = Math.min(this.metres, 220);
    }
    if (mode !== "top" && this.tool === "stand") this.setTool(null);
    this.keys.clear();
    this.applyCut();
    this.resize();
    this.events.onMode(mode);
  }

  setTool(tool: Tool | null) {
    const isChange =
      tool && (isStructureKind(tool) || isHeld(tool) || tool === "remove");
    if (this.watched && tool) return;
    if (this.replay && isChange) {
      this.toolWheel.close();
      this.events.onNotice("Закройте запись, чтобы ставить и бросать");
      return;
    }
    if (tool === "gun" && this.mode !== "walk") {
      this.toolWheel.close();
      this.events.onNotice("Автомат — на прогулке, клавиша 3");
      return;
    }
    this.putBack();
    this.arsenal.letGo();
    this.tool = tool;
    if (tool && isGrenadeKind(tool)) {
      if (isRound(tool)) this.lastRound = tool;
      else this.lastGrenade = tool;
    }
    this.toolWheel.close();
    this.structures.hideGhost();
    this.throwLine.hide();
    this.events.onTool(tool);
    this.redraw();
  }

  applySettings(settings: MapSettings) {
    this.settings = settings;
    const speeds = speedsOf(settings);
    this.walker.walkSpeed = speeds.walk;
    this.walker.runSpeed = speeds.run;
    this.arsenal.setScope(settings.scope);
    const { uniforms } = this.world;
    uniforms.uLimit.value = settings.viewMetres[settings.viewStep];
    uniforms.uSeesBeyond.value = settings.seesBeyond ? 1 : 0;
    this.sight.isStale = true;
    this.checkSightEnemy();
    this.redraw();
  }

  /** Hides what is higher than this many metres over the lowest ground. Only from above. */
  setCut(height: number | null) {
    this.cut = height;
    this.applyCut();
  }

  private applyCut() {
    this.world.materials.setCut(this.mode === "top" ? this.cut : null);
    this.redraw();
  }

  get cutRange() {
    const { min, max } = this.world.bounds;
    return { min: Math.floor(min.y), max: Math.ceil(max.y) };
  }

  setStick(stick: Partial<typeof this.stick>) {
    this.stick = { ...this.stick, ...stick };
  }

  jump() {
    this.isJumpAsked = true;
  }

  changeStance(stance: "crouch" | "prone") {
    if (this.ride || this.grip) return;
    this.isGettingUp = false;
    // Going back, one falls on the back.
    this.isOnBack =
      stance === "prone" &&
      (this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    this.bodyYaw = this.yaw;
    const next = this.walker.stance === stance ? "stand" : stance;
    if (!this.walker.setStance(next)) {
      this.events.onNotice("Здесь не встать в полный рост");
    }
  }

  turnGhost(steps: number) {
    this.ghostTurn += steps * TURN_STEP;
    this.redraw();
  }

  /** What there is to save as a plan. */
  getLayout(name: string): Layout {
    return { name, placed: this.structures.all };
  }

  /** A saved plan takes the place of what stands. For everyone in the room, if they are together. */
  loadLayout(layout: Layout) {
    this.closeReplay();
    if (this.events.send({ t: "load", layout })) return;
    this.recorder?.add({ t: "loaded", layout, by: "" });
    this.showPlaced(layout.placed);
  }

  clearRuler() {
    this.ruler.clear();
    if (this.tool === "ruler") this.setTool(null);
    this.reportScene();
  }

  /** Shows what is seen from there. Without a place, from where the player is. */
  look(stance: Stance, at?: Vector3) {
    let place = at ?? (this.sight.isOn ? this.sight.at : null);
    if (!place) {
      // Under a camera in the air nobody stands, so their eyes are where it is.
      const eye = this.isStanding ? this.walker.position : this.eye;
      const { eyes } = HEIGHTS[stance];
      place = this.isStanding ? eye : eye.clone().setY(eye.y - eyes);
    }
    this.sightEnemy = null;
    this.sight.show(place, stance);
    this.reportScene();
  }

  /** What an enemy sees. */
  private lookAs(placed: Placed) {
    this.sightEnemy = placed.id;
    const stance = stanceOfEnemy(placed.kind) ?? "stand";
    const angle = MathUtils.degToRad(this.settings.enemySector);
    const sector = { turn: placed.turn, angle };
    this.sight.show(new Vector3(...placed.at), stance, sector);
    this.reportScene();
  }

  /** After the enemy was taken away, or looks further to the sides. */
  private checkSightEnemy() {
    if (!this.sightEnemy) return;
    const { enemies } = this.stage.structures;
    const enemy = enemies.find(({ placed }) => placed.id === this.sightEnemy);
    if (enemy) this.lookAs(enemy.placed);
    else this.clearSight();
  }

  clearSight() {
    this.sightEnemy = null;
    this.sight.hide();
    this.world.materials.setSight(false);
    if (this.tool === "sight") this.setTool(null);
    this.reportScene();
  }

  // --- Recordings ---

  startRecording() {
    this.closeReplay();
    this.recorder = new Recorder(this.structures.all);
  }

  stopRecording() {
    const { recorder } = this;
    if (!recorder) return;
    this.recorder = null;
    this.events.onRecorded(recorder.finish());
  }

  private everyone(): Recorded[] {
    return [
      {
        key: "me",
        name: this.name,
        number: this.self.number,
        pose: this.pose(),
      },
      ...this.people.all.map(({ person, figure }) => ({
        key: person.id,
        name: person.name,
        number: person.number,
        pose: figure.pose,
      })),
    ];
  }

  openReplay(recording: Recording) {
    this.closeReplay();
    this.setTool(null);
    const replay = new Replay(recording, this.looks, this.floorUnder);
    replay.onStructures = () => (this.isChanged = true);
    replay.effects.onBurst = (thrown) => this.blindEnemies(thrown);
    this.enemies.clear();
    this.scene.add(replay.group);
    this.replay = replay;
    this.showLive(false);
  }

  closeReplay() {
    if (!this.replay) return;
    if (this.watched?.kind === "track") this.watch(null);
    this.scene.remove(this.replay.group);
    this.replay.dispose();
    this.replay = null;
    this.enemies.clear();
    this.showLive(true);
  }

  /** What happens now goes on behind a recording, but isn't drawn. */
  private showLive(isShown: boolean) {
    for (const { group } of [this.structures, this.effects, this.people]) {
      group.visible = isShown;
    }
    this.isChanged = true;
    this.redraw();
  }

  toggleReplay() {
    this.replay?.toggle();
  }

  seekReplay(time: number) {
    this.replay?.seek(time);
    this.redraw();
  }

  setReplaySpeed(speed: number) {
    if (this.replay) this.replay.speed = speed;
  }

  // --- Somebody else's camera ---

  /** Null gives the player their own camera back, where it was. */
  watch(watched: Watched | null) {
    if (!watched && !this.watched) return;
    if (watched && !this.watched) {
      this.lastPose = this.pose();
      this.setTool(null);
      this.unlock();
      const { mode, yaw, pitch, metres, topYaw, cut } = this;
      const eye = this.eye.clone();
      const middle = this.middle.clone();
      this.kept = { mode, yaw, pitch, metres, topYaw, cut, eye, middle };
    }
    const wasLed = this.watched?.kind === "lead";
    this.watched = watched;
    this.hasJustSwitched = true;
    if (wasLed) this.showLeadTools(null);
    if (watched?.kind === "lead") this.showLeadTools(this.leadView);
    if (!watched && this.kept) {
      const { mode, eye, middle, ...rest } = this.kept;
      this.kept = null;
      this.lastPose = null;
      Object.assign(this, rest);
      this.eye.copy(eye);
      this.middle.copy(middle);
      this.switchTo(mode);
    }
    this.reportScene();
  }

  toggleLead() {
    this.events.send({ t: "lead", isOn: this.lead?.id !== this.self.id });
  }

  private setLead(id: string | null) {
    const wasMe = this.lead?.id === this.self.id;
    const person = this.people.all.find((other) => other.person.id === id);
    const name = id === this.self.id ? this.name : person?.person.name;
    const before = this.lead;
    this.lead = id && name !== undefined ? { id, name } : null;
    this.sentView = "";
    if (!this.lead || this.lead.id === this.self.id) {
      if (this.watched?.kind === "lead") this.watch(null);
      if (before && !wasMe && !this.lead) {
        this.events.onNotice("Показ закончен");
      }
    } else if (!this.replay) {
      this.watch({ kind: "lead" });
      this.events.onNotice(`Ведёт ${this.lead.name}: вы смотрите его камерой`);
    }
    this.reportScene();
  }

  /** What the one who leads measures and looks at. */
  private showLeadTools(view: CameraView | null) {
    this.sightEnemy = null;
    this.ruler.clear();
    this.sight.hide();
    this.world.materials.setSight(false);
    if (view?.ruler) {
      for (const at of view.ruler) {
        this.ruler.add(new Vector3(...at), this.castLook);
      }
    }
    if (view?.sight) {
      const { at, stance, sector } = view.sight;
      this.sight.show(new Vector3(...at), stance, sector);
    }
    this.measure();
  }

  private watchedView(): CameraView | null {
    const { watched, replay } = this;
    if (watched?.kind === "lead") return this.leadView;
    if (!watched || !replay) return null;
    const pose = replay.people.find(String(watched.index))?.pose;
    if (!pose) return null;
    const [x, y, z] = pose.at;
    const eyes = pose.isAway ? 0 : HEIGHTS[pose.stance].eyes;
    return {
      isTop: false,
      at: [x, y + eyes, z],
      yaw: pose.yaw,
      pitch: pose.pitch,
      metres: this.metres,
      cut: null,
      ruler: null,
      sight: null,
    };
  }

  private follow(seconds: number) {
    const view = this.watchedView();
    if (!view) return;
    const mode = view.isTop ? "top" : "fly";
    if (mode !== this.mode) {
      this.hasJustSwitched = true;
      this.switchTo(mode);
    }
    const at = new Vector3(...view.at);
    const place = view.isTop ? this.middle : this.eye;
    const isFar = !view.isTop && place.distanceTo(at) > WATCH_JUMP_METRES;
    const share =
      this.hasJustSwitched || isFar
        ? 1
        : 1 - Math.exp(-WATCH_CATCH_UP * seconds);
    this.hasJustSwitched = false;
    const turned = (from: number, to: number) =>
      from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;
    place.lerp(at, share);
    if (view.isTop) {
      this.topYaw = turned(this.topYaw, view.yaw);
      this.metres += (view.metres - this.metres) * share;
    } else {
      this.yaw = turned(this.yaw, view.yaw);
      this.pitch += (view.pitch - this.pitch) * share;
    }
    if (view.cut !== this.cut) {
      this.cut = view.cut;
      this.applyCut();
    }
    this.redraw();
  }

  /** Without moving the camera, unlike `setMode`. */
  private switchTo(mode: Mode) {
    this.mode = mode;
    this.letGoOfKeys();
    this.applyCut();
    this.resize();
    this.events.onMode(mode);
  }

  private ownView(): CameraView {
    const isTop = this.mode === "top";
    const round = (value: number) => Math.round(value * 1000) / 1000;
    const at = isTop
      ? this.middle
      : this.mode === "walk"
        ? this.walkerEye()
        : this.eye;
    return {
      isTop,
      at: at.toArray().map(round) as Vec3,
      yaw: round((isTop ? this.topYaw : this.yaw) % (Math.PI * 2)),
      pitch: round(this.pitch),
      metres: round(this.metres),
      cut: isTop ? this.cut : null,
      ruler: this.ruler.points,
      sight: this.sight.place,
    };
  }

  private sendView(time: number) {
    const isLeading = this.lead !== null && this.lead.id === this.self.id;
    if (!isLeading || time - this.viewAt < POSE_EVERY_MS) return;
    this.viewAt = time;
    const view = this.ownView();
    const text = JSON.stringify(view);
    if (text === this.sentView) return;
    if (this.events.send({ t: "view", view })) this.sentView = text;
  }

  /** What the player put up before, or what the others have. */
  showPlaced(placed: readonly Placed[]) {
    this.structures.replaceAll(placed);
    this.reportPlaced();
  }

  clearPlaced() {
    if (this.events.send({ t: "clear" })) return;
    const ids = this.structures.all.map(({ id }) => id);
    this.recorder?.add({ t: "remove", ids });
    this.showPlaced([]);
  }

  goTo(id: string) {
    const figure = this.people.find(id);
    if (!figure?.pose) return;
    if (this.mode === "top") {
      this.middle.copy(figure.position);
      this.metres = Math.min(this.metres, 120);
    } else if (this.mode === "walk") {
      this.standAt(figure.position.clone().add(new Vector3(0.8, 0.5, 0.8)));
    } else {
      this.setMode("fly");
      this.eye.copy(figure.position).add(new Vector3(0, 6, 8));
      this.yaw = 0;
      this.pitch = -0.5;
    }
    this.redraw();
  }

  goHome() {
    if (this.mode === "top") {
      this.world.bounds.getCenter(this.middle);
      this.metres = this.world.bounds.max.z - this.world.bounds.min.z;
      this.topYaw = 0;
      this.redraw();
    } else if (this.mode === "walk") {
      this.standAt(this.world.bounds.getCenter(new Vector3()));
    }
  }

  /** What the others do. Null when the player is on their own again. */
  receive(message: ToBrowser | null) {
    this.redraw();
    if (!message) {
      this.isShared = false;
      this.setLead(null);
      this.people.clear();
      return;
    }
    this.recorder?.add(message);
    const now = performance.now() / 1000;
    switch (message.t) {
      case "welcome":
        this.isShared = true;
        this.sentPose = "";
        this.people.clear();
        for (const person of message.people) {
          if (person.id !== message.you) this.people.add(person);
          else this.self = { id: person.id, number: person.number };
        }
        this.leadView = message.view;
        this.setLead(message.lead);
        this.showPlaced(message.placed);
        for (const { age, ...thrown } of message.thrown) {
          this.effects.add(thrown, now, age);
        }
        break;
      case "join":
        this.people.add(message.person);
        break;
      case "leave":
        this.people.remove(message.id);
        break;
      case "poses":
        for (const [id, pose] of Object.entries(message.poses)) {
          this.people.setPose(id, pose);
        }
        break;
      case "put":
        this.structures.add(message.placed);
        this.reportPlaced();
        break;
      case "remove":
        for (const id of message.ids) {
          this.structures.remove(id);
          this.effects.remove(id);
        }
        this.reportPlaced();
        break;
      case "throw":
        this.effects.add(message.thrown, now);
        break;
      case "ping":
        this.addPing(new Vector3(...message.at), message.by);
        break;
      case "shot":
        if (this.replay) break;
        this.showShot(new Vector3(...message.from), new Vector3(...message.to));
        if (message.hit === this.self.id) this.hurt(ME);
        break;
      case "loaded":
        this.showPlaced(message.layout.placed);
        this.events.onNotice(`План «${message.layout.name}» от ${message.by}`);
        break;
      case "lead":
        this.leadView = null;
        this.setLead(message.id);
        break;
      case "view": {
        const { ruler, sight } = this.leadView ?? {};
        const tools = JSON.stringify([ruler ?? null, sight ?? null]);
        const { view } = message;
        this.leadView = view;
        const isSame = tools === JSON.stringify([view.ruler, view.sight]);
        if (this.watched?.kind === "lead" && !isSame) this.showLeadTools(view);
        break;
      }
      case "refused":
        this.events.onNotice(message.text);
        break;
    }
  }

  lock() {
    // A dialog needs the cursor, too.
    if (this.isAltHeld || document.querySelector("dialog:modal")) return;
    if (this.watched || (this.mode !== "fly" && this.mode !== "walk")) return;
    // Some browsers answer with a promise. Right after Esc they refuse for a second.
    Promise.resolve(this.canvas.requestPointerLock()).catch(() => {
      if (this.canLock && ++this.refusals >= 3) {
        this.canLock = false;
        this.events.onNotice(
          "Браузер не отдаёт мышь: оглядывайтесь, зажав кнопку",
        );
      }
    });
  }

  unlock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  dispose() {
    this.isDisposed = true;
    this.dropHold();
    this.dropThrow();
    cancelAnimationFrame(this.frame);
    this.unlock();
    this.abort.abort();
    this.resizeObserver.disconnect();
    this.world.dispose();
    this.closeReplay();
    this.structures.dispose();
    this.looks.dispose();
    this.effects.dispose();
    this.effectPass.dispose();
    this.ropeMarks.dispose();
    this.ruler.dispose();
    this.sight.dispose();
    this.people.clear();
    this.me.dispose();
    this.throwLine.dispose();
    this.enemies.dispose();
    this.tracers.dispose();
    this.arsenal.dispose();
    this.enemyViews.dispose();
    this.shotSound.dispose();
    for (const { element } of this.labels.values()) element.remove();
    this.renderer.dispose();
  }

  // --- Every frame ---

  private readonly tick = (time: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const seconds = Math.min((time - this.lastTime) / 1000, 0.1);
    this.lastTime = time;
    this.frames++;

    this.replay?.update(seconds);
    if (this.watched) this.follow(seconds);
    else this.move(seconds);
    this.updateHands(seconds);
    if (this.recorder) {
      this.recorder.update(seconds, () => this.everyone());
      if (this.recorder.isFull) {
        this.events.onNotice("Запись достигла предельной длины");
        this.stopRecording();
      }
    }
    const centre = this.isStanding ? this.walkerEye() : this.focus();
    const { uniforms } = this.world;
    // In the air there is nobody whose sight could be limited but the one who flies.
    uniforms.uCentre.value.copy(this.mode === "fly" ? this.eye : centre);
    if (this.isChanged && time - this.checkedAt > CHECK_EVERY_MS) {
      this.isChanged = false;
      this.checkedAt = time;
      this.sight.isStale = true;
      this.enemyViews.redo(time / 1000, this.world.pending > 0);
      this.measure();
    }
    // Before the tiles are shown as usual: a sight needs others.
    if (this.sight.isOn && this.sight.isStale) this.drawSight();
    this.updateEnemyViews(time / 1000);
    this.world.update(this.focus(), this.detailRadius());
    this.updateEnemies(seconds);
    this.tracers.update(seconds);
    this.sendPose(time);
    this.sendView(time);
    if (time - this.hudAt >= HUD_EVERY_MS) this.reportHud(time);

    const isStill =
      this.mode === "top" &&
      !this.stage.effects.isActive &&
      !this.enemies.isActive &&
      !this.tracers.isActive &&
      !this.replay?.isPlaying;
    if (isStill && time > this.drawUntil) return;
    this.draw(time / 1000, seconds);
  };

  /** What is on the map: now, or in the recording that is open. */
  private get stage(): Pick<Replay, "structures" | "effects" | "people"> {
    const { structures, effects, people } = this;
    return this.replay ?? { structures, effects, people };
  }

  private sightMetres() {
    const { viewMetres, viewStep } = this.settings;
    return Math.min(viewMetres[viewStep], MAX_SIGHT_METRES);
  }

  /** Tiles that a shot goes through or somebody looks at, wherever the camera is. */
  private isNeeded(box: Box3) {
    const { sight, ride } = this;
    if (ride && box.distanceToPoint(ride.end) <= 3) return true;
    if (sight.isOn) {
      const isLight = this.settings.quality === "light";
      const reach = isLight ? LIGHT_SIGHT_METRES : this.sightMetres();
      if (box.distanceToPoint(sight.at) <= reach) return true;
    }
    if (!this.ruler.ends) return false;
    const [from, to] = this.ruler.ends;
    if (box.containsPoint(from)) return true;
    const direction = to.clone().sub(from);
    const ray = new Ray(from, direction.clone().normalize());
    const entry = ray.intersectBox(box, new Vector3());
    return entry !== null && entry.distanceTo(from) <= direction.length();
  }

  private drawSight() {
    const far = this.sightMetres();
    this.withOnlyBlocking(this.sight.at, far, (blocking) =>
      this.sight.update(this.scene, blocking, far),
    );
    this.world.materials.setSight(true);
    this.redraw();
  }

  /** For drawing what is seen from there. The next frame shows everything again. */
  private withOnlyBlocking(
    from: Vector3,
    far: number,
    render: (blocking: Object3D[]) => void,
  ) {
    const { structures } = this.stage;
    structures.hideGhost();
    structures.showWithin(from, far);
    // Nobody hides behind an enemy.
    for (const { mesh } of structures.enemies) mesh.visible = false;
    this.world.showBlocking(from, far);
    // A group inside a recording: everything else in it stops no looks.
    const { replay } = this;
    if (replay) {
      replay.effects.group.visible = false;
      replay.people.group.visible = false;
    }
    render([this.world.group, replay?.group ?? structures.group]);
    if (replay) {
      replay.effects.group.visible = true;
      replay.people.group.visible = true;
    }
  }

  /** Bullets go through glass and grates, more or less. */
  private readonly castLook = (ray: Ray, far: number) => {
    const box = this.around(ray, far);
    const solid = [
      ...this.world.collidersIn(box),
      ...this.stage.structures.covers,
    ].filter(({ kind }) => kind !== "glass" && kind !== "cutout");
    return castRay(solid, ray, far);
  };

  private measure() {
    this.ruler.measure(this.castLook, !this.world.hasAllNeeded);
    this.reportScene();
    this.redraw();
  }

  private draw(now: number, seconds: number) {
    const { camera } = this;
    const { uniforms } = this.world;
    const isTop = this.mode === "top";
    if (isTop) this.aimFromAbove();
    else this.aim();
    const isOnFoot = this.mode === "walk" && !this.watched;
    const isBeside = isOnFoot && this.isBeside;
    if (isBeside) this.stepAside();
    camera.updateMatrixWorld();
    uniforms.uCamera.value.copy(camera.position);
    // The camera above is only a drawing plane, there is no air between it and the map.
    uniforms.uHaze.value = isTop ? 0 : 0.0005;
    const isUnlimited = isTop && !this.isStanding;
    const metres = this.settings.viewMetres[this.settings.viewStep];
    uniforms.uLimit.value = isUnlimited ? 0 : metres;
    // Seen from above the rest of the map never disappears: there it would only be a hole.
    uniforms.uSeesBeyond.value = isTop || this.settings.seesBeyond ? 1 : 0;
    const limit = isTop || this.settings.seesBeyond ? Infinity : metres;
    const centre = uniforms.uCentre.value;

    const { stage, replay, watched } = this;
    stage.structures.showWithin(centre, limit);
    stage.effects.showAs(this.settings.seenBy);
    const labels = stage.effects.update(
      replay?.time ?? now,
      centre,
      limit,
      this.mode !== "walk",
    );
    const isInside = (at: Vector3) =>
      !isTop &&
      Math.hypot(at.x - camera.position.x, at.z - camera.position.z) < 0.7 &&
      Math.abs(camera.position.y - at.y - 1) < 1.2;
    const metresPerPixel = isTop
      ? this.metres / this.canvas.clientHeight
      : null;
    const hiddenId = !watched
      ? null
      : watched.kind === "lead"
        ? this.lead?.id
        : String(watched.index);
    for (const { person, figure } of stage.people.all) {
      // A recording already knows where they are between two moments.
      figure.update(seconds, metresPerPixel, replay !== null);
      const { pose } = figure;
      const isShown =
        pose !== null &&
        person.id !== hiddenId &&
        // Whoever stands in the camera would only be a wall of one colour.
        !isInside(figure.position) &&
        (pose.isAway || figure.position.distanceTo(centre) <= limit);
      figure.group.visible = isShown;
      if (!isShown) continue;
      const away = Math.round(figure.position.distanceTo(centre));
      labels.push({
        id: `person-${person.id}`,
        at: figure.position
          .clone()
          .setY(figure.position.y + figure.labelHeight),
        text: isTop ? person.name : `${person.name} · ${away} м`,
        colour: figure.colour,
      });
    }

    this.me.group.visible =
      this.isStanding && (this.mode !== "walk" || isBeside) && !replay;
    if (this.me.group.visible) {
      const pose = this.pose();
      this.me.setPose({
        ...pose,
        at: this.walker.position.toArray(),
        isAway: false,
      });
      this.me.update(seconds, metresPerPixel, true);
    }
    const { enemies } = stage.structures;
    this.enemies.draw(metresPerPixel, enemies);
    this.tracers.draw(camera.position, metresPerPixel);
    // On foot they are to be found with one's own eyes.
    if (this.mode !== "walk") this.labelEnemies(labels, centre, limit);
    while (this.pings[0]?.until < now) this.pings.shift();
    for (const { id, at, by } of replay?.pings ?? this.pings) {
      const away = Math.round(at.distanceTo(centre));
      const text = isUnlimited ? `▼ ${by}` : `▼ ${by} · ${away} м`;
      labels.push({ id, at, text, colour: "#ffd54f" });
    }

    this.showRopes(labels, centre, limit);
    this.showTool();
    this.showRuler(labels);
    this.effectPass.render(
      this.renderer,
      this.scene,
      camera,
      stage.effects.zones,
    );
    if (isOnFoot && !isBeside) {
      const { velocity, isMoving } = this.walker;
      const speed = Math.hypot(velocity.x, velocity.z);
      this.arsenal.draw(this.renderer, this.perspective, seconds, {
        speed: this.airTime === 0 && isMoving ? speed : 0,
        isRunning: speed > this.walker.walkSpeed * 1.2,
        isInAir: this.airTime > 0.1,
        grips: this.grip?.grips ?? null,
      });
    }
    this.showLabels(labels, camera);
  }

  // --- The hands of the player on foot ---

  private updateHands(seconds: number) {
    const { arsenal, walker, tool } = this;
    const isOnFoot = this.mode === "walk" && !this.watched && !this.replay;
    arsenal.update(seconds, {
      held: isOnFoot && isHeld(tool) ? tool : null,
      isBusy: this.ride !== null || this.grip !== null,
      stance: walker.stance,
      isMoving: walker.isMoving,
      isInAir: this.airTime > 0.1,
    });
    const half = MathUtils.degToRad(this.settings.fov / 2);
    const fov =
      MathUtils.radToDeg(Math.atan(Math.tan(half) / arsenal.zoom)) * 2;
    if (Math.abs(fov - this.perspective.fov) < 1e-4) return;
    this.perspective.fov = fov;
    this.perspective.updateProjectionMatrix();
  }

  private showShot(from: Vector3, to: Vector3) {
    this.tracers.add(from, to);
    this.playShot(from);
    this.redraw();
  }

  private kick(up: number, side: number) {
    const most = MAX_PITCH;
    this.pitch = Math.min(most, this.pitch + MathUtils.degToRad(up));
    this.yaw += MathUtils.degToRad(side);
  }

  /** One bullet: to the first wall, enemy or player on its way. */
  private shoot(spread: number, up: number, side: number) {
    const eye = this.walkerEye();
    const look = this.lookDirection();
    const flat = Math.hypot(look.x, look.z) || 1;
    const right = new Vector3(-look.z / flat, 0, look.x / flat);
    const above = new Vector3().crossVectors(right, look);
    const off = Math.tan(MathUtils.degToRad(spread)) * Math.sqrt(Math.random());
    const angle = Math.random() * Math.PI * 2;
    const direction = look
      .clone()
      .addScaledVector(right, Math.cos(angle) * off)
      .addScaledVector(above, Math.sin(angle) * off)
      .normalize();
    const ray = new Ray(eye, direction);
    const wall = this.castLook(ray, GUN.metres);
    let to = wall?.point ?? ray.at(GUN.metres, new Vector3());
    let reach = wall?.distance ?? GUN.metres;

    const enemy = this.structures.hitEnemy(ray, reach);
    let isHead = enemy?.isHead ?? false;
    if (enemy) {
      to = enemy.point;
      reach = to.distanceTo(eye);
    }
    let hit: string | undefined;
    for (const { person, figure } of this.people.all) {
      const { pose, position } = figure;
      if (!pose || pose.isAway) continue;
      const target = { id: person.id, at: position, stance: pose.stance };
      const metres = metresTo(target, ray);
      if (metres === null || metres > reach) continue;
      reach = metres;
      to = ray.at(metres, new Vector3());
      hit = person.id;
      isHead = to.y > position.y + HEIGHTS[pose.stance].body - 0.32;
    }

    const isAimed = this.arsenal.arms === "aim";
    const muzzle = eye
      .clone()
      .addScaledVector(right, isAimed ? 0 : 0.13)
      .addScaledVector(above, isAimed ? -0.09 : -0.14)
      .addScaledVector(look, 0.75);
    this.showShot(muzzle, to);
    if (enemy || hit) this.markHit(isHead);
    if (this.isShared) {
      const round = (at: Vector3) =>
        at.toArray().map((value) => Math.round(value * 100) / 100) as Vec3;
      const shot = { from: round(muzzle), to: round(to) };
      this.events.send({ t: "shot", ...shot, ...(hit && { hit }) });
    }
    this.kick(up, side);
  }

  /** Four strokes round the middle, red for a head. */
  private markHit(isHead: boolean) {
    const marker = document.createElement("div");
    marker.dataset.hit = isHead ? "head" : "body";
    marker.style.cssText =
      "position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px";
    const colour = isHead ? "#ff4d42" : "#ffffff";
    marker.innerHTML = `<svg viewBox="0 0 34 34" fill="none" stroke-linecap="round"><g stroke="#000" stroke-opacity=".55" stroke-width="4"><path d="${HIT_PATH}"/></g><path stroke="${colour}" stroke-width="2" d="${HIT_PATH}"/></svg>`;
    this.overlay.append(marker);
    marker
      .animate(
        [
          { opacity: 1, transform: "scale(1.25)" },
          { opacity: 1, transform: "scale(1)", offset: 0.3 },
          { opacity: 0, transform: "scale(1)" },
        ],
        { duration: 260 },
      )
      .finished.catch(() => {})
      .finally(() => marker.remove());
    if (this.settings.hasShotSound) this.shotSound.playHit();
  }

  /** A round or anything else that explodes: whom its splinters reach. */
  private blast({ kind, to, by }: Throw) {
    if (effectOf(kind) !== "blast") return;
    const at = new Vector3(...to);
    this.playShot(at, true);
    const { radius } = grenadeOf(kind);
    const reaches = (target: Vector3) =>
      target.distanceTo(at) <= radius && this.isClearOfWalls(at, target);
    if (this.mode === "walk" && reaches(this.walkerEye())) this.hurt(ME);
    if (by !== this.name || this.mode === "top") return;
    const { enemies } = this.stage.structures;
    if (enemies.some(({ placed }) => reaches(eyesOf(placed)))) {
      this.markHit(false);
    }
  }

  // --- Enemies ---

  private readonly isClearBetween = (from: Vector3, to: Vector3) => {
    const isSmoky = this.stage.effects.isSmokeBetween(from, to);
    return !isSmoky && this.isClearOfWalls(from, to);
  };

  private readonly isClearOfWalls = (from: Vector3, to: Vector3) => {
    const way = to.clone().sub(from);
    const far = way.length();
    return !this.castLook(new Ray(from, way.normalize()), far - 0.1);
  };

  /** Everybody who stands on the map. Whoever flies isn't there. */
  private targets(): Target[] {
    const { stage, walker } = this;
    const others = stage.people.all.flatMap(({ person, figure }) => {
      const { pose } = figure;
      if (!pose || pose.isAway) return [];
      const at = new Vector3(...pose.at);
      return [{ id: person.id, at, stance: pose.stance }];
    });
    if (!this.isStanding || this.replay) return others;
    const { position, stance } = walker;
    return [...others, { id: ME, at: position.clone(), stance }];
  }

  /** Before the tiles are shown as usual, like the sight. */
  private updateEnemyViews(now: number) {
    const { settings, stage, world, enemyViews } = this;
    const placed = stage.structures.enemies.map((enemy) => enemy.placed);
    enemyViews.prune(placed);
    const isWanted = showsEnemyView(settings.enemyView, this.mode);
    // The sight has colours of its own.
    const isShown = isWanted && !this.sight.isOn;
    enemyViews.show(isShown, this.mode === "top");
    if (isShown && placed.length > 0 && world.loaded >= world.total) {
      const range = this.sightMetres();
      const isNew = enemyViews.update(now, placed, {
        sector: MathUtils.degToRad(settings.enemySector),
        range,
        scene: this.scene,
        withOnlyBlocking: (from, render) =>
          this.withOnlyBlocking(from, range, render),
        clearMetres: (from, way, most) =>
          this.castLook(new Ray(from, way), most)?.point.distanceTo(from) ??
          most,
      });
      if (isNew) this.redraw();
    }
    world.materials.setWatched(isShown && enemyViews.hasAny);
  }

  /** Some place that an enemy sees straight from the head. */
  private somewhereSeenBy(placed: Placed) {
    const eyes = eyesOf(placed);
    const sector = MathUtils.degToRad(this.settings.enemySector);
    const range = this.sightMetres();
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = placed.turn + (Math.random() - 0.5) * sector;
      const metres = MathUtils.lerp(5, range, Math.random());
      // Around where somebody would be on a floor as high as theirs.
      const down = (Math.random() * 2 - 0.6) / metres;
      const way = new Vector3(-Math.sin(angle), -down, -Math.cos(angle));
      const hit = this.castLook(new Ray(eyes, way.normalize()), range);
      if (hit && hit.point.distanceTo(eyes) > 3) return hit.point;
    }
    return null;
  }

  private updateEnemies(seconds: number) {
    const { replay, stage, settings, world } = this;
    const sector = MathUtils.degToRad(settings.enemySector);
    const range = this.sightMetres();
    const { enemies } = stage.structures;
    // While walls are missing they would see through them.
    const isLoaded = world.loaded >= world.total;
    const isPaused = replay !== null && !replay.isPlaying;
    this.enemies.update(isPaused || !isLoaded ? 0 : seconds, enemies, {
      targets: enemies.length > 0 ? this.targets() : [],
      fire: settings.enemyFire,
      range,
      sector,
      pick: (placed) => this.somewhereSeenBy(placed),
      isClear: this.isClearBetween,
      hit: (ray, far) => this.castLook(ray, far)?.point ?? null,
    });
    // From above nothing is drawn while all is still, and then nobody would see them begin.
    if (enemies.length > 0 && settings.enemyFire === "always") this.redraw();
  }

  private blindEnemies({ kind, to }: Throw) {
    if (effectOf(kind) !== "flash") return;
    const { radius, seconds } = grenadeOf(kind);
    const at = new Vector3(...to);
    const { enemies } = this.stage.structures;
    this.enemies.blind(at, radius, seconds, this.isClearBetween, enemies);
  }

  private labelEnemies(labels: PlacedLabel[], centre: Vector3, limit: number) {
    const { stage, enemies } = this;
    for (const { placed } of stage.structures.enemies) {
      const at = new Vector3(...placed.at);
      if (at.distanceTo(centre) > limit) continue;
      const { target, isBlind } = enemies.describe(placed.id);
      const person = stage.people.all.find(
        ({ person: { id } }) => id === target,
      );
      const seen = target === ME ? "вас" : person?.person.name;
      const state = isBlind ? " · ослеплён" : seen ? ` · видит: ${seen}` : "";
      const { body } = HEIGHTS[stanceOfEnemy(placed.kind) ?? "stand"];
      at.y += body + 0.35;
      const text = `Враг${state}`;
      labels.push({ id: `enemy-${placed.id}`, at, text, colour: ENEMY_COLOUR });
    }
  }

  /** From above their mark is larger than they are. */
  private enemyNear({ x, z }: Vector3) {
    const isTop = this.mode === "top";
    const metresPerPixel = this.metres / this.canvas.clientHeight;
    const reach = isTop ? Math.max(1.2, metresPerPixel * 16) : 1.2;
    const metres = ({ at }: Placed) => Math.hypot(at[0] - x, at[2] - z);
    const [nearest] = this.stage.structures.enemies
      .map(({ placed }) => placed)
      .sort((a, b) => metres(a) - metres(b));
    return nearest && metres(nearest) <= reach ? nearest : null;
  }

  private playShot(from: Vector3, isBlast = false) {
    if (!this.settings.hasShotSound) return;
    const isTop = this.mode === "top";
    const listener = isTop ? this.middle : this.camera.position;
    const yaw = isTop ? this.topYaw : this.yaw;
    const { x, z } = from.clone().sub(listener).normalize();
    const side = x * Math.cos(yaw) - z * Math.sin(yaw);
    this.shotSound.play(from, listener, side, isBlast);
  }

  /** Only shows it: nobody dies here. */
  private hurt(id: string) {
    const now = performance.now();
    if (id !== ME || this.mode !== "walk" || now - this.hurtAt < 120) return;
    this.hurtAt = now;
    this.cover(
      "background:radial-gradient(ellipse at center,transparent 45%,rgb(190 10 10/0.75))",
      [0.9, 0],
      420,
    );
  }

  private showRopes(labels: PlacedLabel[], centre: Vector3, limit: number) {
    const { ropeMarks, mode, settings } = this;
    const isTop = mode === "top";
    ropeMarks.group.visible = settings.showsRopes;
    ropeMarks.update(isTop ? this.metres / 220 : 0.12, centre, limit);
    if (isTop && settings.showsRopes) labels.push(...ropeMarks.labels);
    if (mode !== "walk" || this.ride || this.watched) return;
    const reachable = this.ropeInReach();
    if (!reachable) return;
    const text = reachable.rope.isUpright ? "F — подъём" : "F — трос";
    const at = reachable.hold;
    labels.push({ id: "rope", at, text, colour: ROPE_COLOUR });
  }

  private showRuler(labels: PlacedLabel[]) {
    const isChoosing = this.tool === "ruler" && !this.ruler.ends;
    const canPoint = this.mode !== "top" || this.pointer !== null;
    const next =
      isChoosing && this.ruler.start && canPoint
        ? (this.aimed()?.point ?? null)
        : null;
    const thickness = this.mode === "top" ? this.metres / 300 : 0.05;
    this.ruler.draw(thickness, next);
    const { start, marks, report } = this.ruler;
    const colour = "#ffffff";
    if (start && next) {
      const text = `${Math.round(start.distanceTo(next))} м`;
      labels.push({ id: "ruler", at: next, text, colour });
    }
    if (!marks || !report) return;
    const text = `${Math.round(report.metres)} м`;
    labels.push({ id: "ruler", at: marks.middle, text, colour });
    if (marks.obstacle && report.blockedAt !== null) {
      labels.push({
        id: "ruler-obstacle",
        at: marks.obstacle,
        text: `Помеха · ${Math.round(report.blockedAt)} м`,
        colour: "#ff5c5c",
      });
    }
  }

  private get camera() {
    return this.mode === "top" ? this.fromAbove : this.perspective;
  }

  private aim() {
    const { perspective } = this;
    perspective.position.copy(
      this.mode === "walk" ? this.walkerEye() : this.eye,
    );
    perspective.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  private aimFromAbove() {
    const { fromAbove, middle, metres } = this;
    const aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    fromAbove.top = metres / 2;
    fromAbove.bottom = -metres / 2;
    fromAbove.right = (metres / 2) * aspect;
    fromAbove.left = -fromAbove.right;
    fromAbove.position.set(middle.x, TOP_HEIGHT, middle.z);
    fromAbove.rotation.set(-Math.PI / 2, this.topYaw, 0, "YXZ");
    fromAbove.updateProjectionMatrix();
  }

  private move(seconds: number) {
    const key = (...names: string[]) =>
      names.some((name) => this.keys.has(name));
    const axis = (plus: boolean, minus: boolean) =>
      Number(plus) - Number(minus);
    const clamp = (value: number) => MathUtils.clamp(value, -1, 1);
    const { stick, settings } = this;
    const right = clamp(
      axis(key("KeyD", "ArrowRight"), key("KeyA", "ArrowLeft")) + stick.right,
    );
    const ahead = clamp(
      axis(key("KeyW", "ArrowUp"), key("KeyS", "ArrowDown")) + stick.ahead,
    );
    const isAsked = key("ShiftLeft", "ShiftRight") || stick.isRunning;
    const isFast = isAsked && !(this.mode === "walk" && this.arsenal.isAlert);
    const isPressed = this.isSpacePressed || this.isJumpAsked;
    this.isSpacePressed = false;
    if (!key("Space")) this.isSpaceUsed = false;

    if (this.mode === "walk" && this.ride) {
      const { ride, walker, settings } = this;
      const isEndReady = this.world.isReadyAt(ride.end);
      this.isWaiting = false;
      if (key("Space") || !ride.update(seconds, settings.ropeSpeed, isEndReady))
        this.ride = null;
      if (key("Space")) walker.velocity.y = Math.max(walker.velocity.y, 0);
      return;
    }
    if (this.mode === "walk") {
      this.isWaiting = !this.world.isReadyAt(this.walker.position);
      if (this.isWaiting) return;
      this.takeHold(isPressed, ahead > 0);
      if (this.grip) {
        const look = this.lookDirection();
        this.airTime = 0;
        this.isJumpAsked = false;
        this.grip = this.grip.update(seconds, {
          right,
          ahead,
          isPressed: isPressed && !this.isJustHeld,
          look,
        });
        this.isJustHeld = false;
        return;
      }
      if (this.isGettingUp && this.walker.setStance("stand")) {
        this.isGettingUp = false;
      }
      const isHeldDown = key("Space") && !this.isSpaceUsed;
      const isJumping = isHeldDown || this.isJumpAsked;
      this.isJumpAsked = false;
      this.walker.update(
        seconds,
        { right, ahead, isRunning: isFast, isJumping },
        this.yaw,
      );
      this.airTime = this.walker.isOnGround ? 0 : this.airTime + seconds;
      this.turnBody();
      if (this.walker.position.y < this.world.bounds.min.y - 10) {
        this.standAt(this.walker.position);
      }
      return;
    }
    this.isWaiting = false;

    if (this.mode === "fly") {
      const up = clamp(axis(key("Space", "KeyE"), key("KeyQ")) + stick.up);
      const speed = settings.flySpeed * (isFast ? 3 : 1) * seconds;
      const direction = this.lookDirection().multiplyScalar(ahead);
      direction.x += Math.cos(this.yaw) * right;
      direction.z -= Math.sin(this.yaw) * right;
      direction.y += up;
      this.eye.addScaledVector(direction, speed);
      const { min, max } = this.world.bounds;
      this.eye.clamp(
        new Vector3(min.x - 200, min.y, min.z - 200),
        new Vector3(max.x + 200, max.y + 400, max.z + 200),
      );
      return;
    }

    const turn = axis(key("KeyQ"), key("KeyE"));
    if (right || ahead || turn) {
      this.topYaw += turn * seconds * 1.5;
      this.pan(right * this.metres * seconds, ahead * this.metres * seconds);
      this.redraw();
    }
  }

  /** Of an edge or a ladder, with Space. */
  private takeHold(isPressed: boolean, isGoingAhead: boolean) {
    if (this.grip) return;
    const { walker, parkour } = this;
    const look = this.lookDirection();
    if (walker.isOnGround) {
      if (isPressed) this.grip = parkour.start(look, isGoingAhead);
    } else if (this.airTime > GRAB_AFTER_SECONDS) {
      const isHeldDown =
        this.keys.has("Space") && !this.isSpaceUsed && isGoingAhead;
      if (isPressed || isHeldDown) this.grip = parkour.grab(look, isPressed);
    }
    if (!this.grip) return;
    this.isJustHeld = true;
    this.isSpaceUsed = true;
    this.isGettingUp = false;
    walker.setStance("stand");
  }

  /** Lying, the head turns first. Whoever looks up and further round rolls over. */
  private turnBody() {
    if (this.walker.stance !== "prone") {
      this.isOnBack = false;
      this.bodyYaw = this.yaw;
      return;
    }
    const off = Math.atan2(
      Math.sin(this.yaw - this.bodyYaw),
      Math.cos(this.yaw - this.bodyYaw),
    );
    const isLookingUp = this.pitch > TWIST.lookUp;
    const isRolling = isLookingUp !== this.isOnBack;
    if (isRolling && Math.abs(off) > TWIST.roll) {
      this.isOnBack = !this.isOnBack;
      this.bodyYaw = this.yaw;
    } else if (this.walker.isMoving) {
      this.bodyYaw = this.yaw;
    } else if (!isRolling && Math.abs(off) > TWIST.follow) {
      this.bodyYaw = this.yaw - Math.sign(off) * TWIST.follow;
    }
  }

  private get moveNow(): Move | null {
    if (this.ride) return "hang";
    if (this.grip) return this.grip.move;
    if (this.isOnBack && this.walker.stance === "prone") return "back";
    return this.airTime > 0.1 ? "air" : null;
  }

  /** Behind the player, unless a wall is there. */
  private stepAside() {
    const { position } = this.perspective;
    const look = this.lookDirection();
    const way = look.multiplyScalar(-BESIDE.back);
    way.y += BESIDE.up;
    way.x += Math.cos(this.yaw) * BESIDE.side;
    way.z -= Math.sin(this.yaw) * BESIDE.side;
    const far = way.length();
    const ray = new Ray(position.clone(), way.normalize());
    const wall = this.cast(ray, far + 0.25);
    const metres = wall ? Math.max(0.1, wall.distance - 0.25) : far;
    position.addScaledVector(ray.direction, metres);
  }

  /** Takes hold of the rope in reach, or lets go of it. */
  private useRope() {
    if (this.ride) {
      this.ride = null;
      return;
    }
    const reachable = this.ropeInReach();
    if (!reachable) return this.events.onNotice("Рядом нет троса");
    this.isGettingUp = false;
    this.grip = null;
    this.walker.setStance("stand");
    this.ride = new RopeRide(
      reachable,
      this.lookDirection(),
      this.walker,
      this.isClear,
    );
  }

  private ropeInReach() {
    return ropeInReach(this.walker.position, this.isClear);
  }

  /** Not quite as far as the second point, or the rope would be in its own way. */
  private readonly isClear = (from: Vector3, to: Vector3) => {
    const direction = to.clone().sub(from);
    const far = direction.length() - 0.3;
    if (far <= 0) return true;
    return !this.castLook(new Ray(from, direction.normalize()), far);
  };

  /** Metres to the right and to the top of the screen. */
  private pan(right: number, up: number) {
    const sin = Math.sin(this.topYaw);
    const cos = Math.cos(this.topYaw);
    this.middle.x += right * cos - up * sin;
    this.middle.z += -right * sin - up * cos;
    this.middle.clamp(this.world.bounds.min, this.world.bounds.max);
  }

  private zoom(factor: number, at?: Vector2) {
    const most = (this.world.bounds.max.z - this.world.bounds.min.z) * 1.3;
    const next = MathUtils.clamp(this.metres * factor, MIN_ZOOM_METRES, most);
    if (at) {
      // What is under the pointer stays there.
      const { clientWidth: width, clientHeight: height } = this.canvas;
      const change = (this.metres - next) / height;
      this.pan((at.x - width / 2) * change, (height / 2 - at.y) * change);
    }
    this.metres = next;
    this.redraw();
  }

  // --- Where things are ---

  /** What the player looks at, or stands in. Full tiles are loaded around it. */
  private focus() {
    if (this.mode === "top") return this.middle;
    return this.mode === "walk" ? this.walker.position : this.eye;
  }

  private detailRadius() {
    const isLight = this.settings.quality === "light";
    if (this.mode === "top") {
      // From afar the light version is just as good.
      if (this.metres > (isLight ? 90 : 420)) return 0;
      return isLight ? 20 : this.metres * 0.6;
    }
    return isLight ? 25 : 170;
  }

  private walkerEye() {
    const { position, eyeHeight } = this.walker;
    return new Vector3(position.x, position.y + eyeHeight, position.z);
  }

  private lookDirection() {
    const flat = Math.cos(this.pitch);
    return new Vector3(
      -Math.sin(this.yaw) * flat,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * flat,
    );
  }

  private *collidersIn(box: Box3): Generator<Collider> {
    yield* this.world.collidersIn(box);
    for (const collider of this.stage.structures.colliders) {
      if (collider.box.intersectsBox(box)) yield collider;
    }
  }

  /** What a player can't walk through. */
  private *obstaclesIn(box: Box3): Generator<Collider> {
    for (const collider of this.collidersIn(box)) {
      if (collider.kind !== "soft") yield collider;
    }
  }

  private cast(ray: Ray, far: number) {
    const end = ray.at(far, new Vector3());
    const box = new Box3().setFromPoints([ray.origin, end]);
    return castRay(this.collidersIn(box), ray, far);
  }

  private floorAt(point: Vector3) {
    const { min, max } = this.world.bounds;
    const ray = new Ray(
      new Vector3(point.x, max.y + 1, point.z),
      new Vector3(0, -1, 0),
    );
    return this.cast(ray, max.y - min.y + 2)?.point.y ?? 0;
  }

  private standAt(point: Vector3) {
    this.ride = null;
    this.grip = null;
    this.airTime = 0;
    this.walker.setStance("stand");
    this.isStanding = true;
    const hasFloor = this.walker.settle(point.clone().setY(point.y + 0.2));
    if (!hasFloor) {
      this.walker.place(point.clone().setY(this.floorAt(point) + 0.1));
    }
    this.redraw();
  }

  /** Where the pointer is on the canvas, or the middle of it while the mouse is caught. */
  private pointerRay() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const isCaught = this.mode !== "top" && !this.pointer;
    const { x, y } =
      this.pointer && !isCaught
        ? this.pointer
        : new Vector2(width / 2, height / 2);
    const raycaster = new Raycaster();
    raycaster.setFromCamera(
      new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2),
      this.camera as Camera,
    );
    return raycaster.ray;
  }

  /** What the player points at: from above the highest floor that isn't cut off. */
  private pointed() {
    const ray = this.pointerRay();
    if (this.mode !== "top") return this.cast(ray, REACH_METRES);
    if (this.cut !== null) {
      const plane = new Plane(new Vector3(0, 1, 0), -this.cut);
      const start = ray.intersectPlane(plane, new Vector3());
      if (start) ray.origin.copy(start);
    }
    return this.cast(ray, 1000);
  }

  private pose(): Pose {
    if (this.lastPose) return this.lastPose;
    const round = (value: number) => Math.round(value * 100) / 100;
    const isAway = this.mode === "fly" || !this.isStanding;
    const at = isAway ? this.focus() : this.walker.position;
    const move = isAway ? null : this.moveNow;
    const arms = this.mode === "walk" ? this.arsenal.arms : null;
    return {
      at: at.toArray().map(round) as Vec3,
      yaw: round(this.yaw),
      pitch: round(this.pitch),
      stance: this.walker.stance,
      isAway,
      ...(move && { move }),
      ...(arms && { arms }),
    };
  }

  private sendPose(time: number) {
    if (!this.isShared || time - this.poseAt < POSE_EVERY_MS) return;
    this.poseAt = time;
    const pose = this.pose();
    const text = JSON.stringify(pose);
    if (text === this.sentPose) return;
    if (this.events.send({ t: "pose", pose })) this.sentPose = text;
  }

  // --- Tools ---

  private showTool() {
    const { tool } = this;
    this.structures.hideGhost();
    this.throwLine.hide();
    if (tool && isStructureKind(tool)) {
      if (this.mode === "top" && !this.pointer) return;
      const place = this.placeAhead(tool);
      if (!place) return;
      const isAllowed = !whyNotPlaced(this.others(), tool);
      this.structures.showGhost(tool, place, this.placeTurn(tool), isAllowed);
      return;
    }
    // Quickly thrown, it isn't the tool.
    const { hands } = this.arsenal;
    const isOnFoot = this.mode === "walk" && !this.watched;
    const kind = isOnFoot && hands.isThrowing ? hands.held : tool;
    const isShown =
      this.settings.showsThrowLine && this.mode !== "top" && isHeld(kind);
    if (!isShown || kind === "gun") return;
    if (isOnFoot && hands.held !== kind) return;
    // As in the game: from the pulled pin until it is thrown.
    const isDue = isRound(kind)
      ? hands.phase === "ready"
      : hands.phase === "cock" || hands.phase === "cocked";
    if (isOnFoot && !isDue) return;
    const { width, height } = this.canvas;
    this.throwLine.show(this.planThrow(kind).points, width, height);
  }

  /** The floor that the player points at. On foot it is before them, as if from the hands. */
  private placeAhead(kind: StructureKind) {
    const isFloor = (hit: Hit | null) => hit !== null && hit.normal.y > 0.5;
    // An enemy isn't built with one's hands: they stand wherever the player points.
    const isEnemy = stanceOfEnemy(kind) !== null;
    if (this.mode !== "walk" || isEnemy) {
      const hit = this.pointed();
      if (!isFloor(hit)) return null;
      const isOnMe =
        this.mode === "walk" &&
        hit!.point.distanceTo(this.walker.position) < MIN_ENEMY_METRES;
      return isOnMe ? null : hit!.point;
    }
    // Nobody builds a tent around themselves.
    const depth = this.looks.depthOf(kind);
    const min = depth + 0.5;
    const max = Math.max(BUILD_METRES, depth + 1.5);
    const ray = this.pointerRay();
    const eye = ray.origin.clone();
    const flat = ray.direction.clone().setY(0);
    const share = flat.length();
    const hit = this.cast(ray, max / Math.max(share, 0.05));
    let pointed = hit ? hit.distance * share : max;
    if (isFloor(hit) && pointed >= min) return hit!.point;
    // Right at a wall the look down would only meet its side.
    if (hit && !isFloor(hit)) pointed -= 0.1;

    // Otherwise on the floor there, or right before a wall.
    let metres = MathUtils.clamp(pointed, min, max);
    const level = new Ray(eye, flat.normalize());
    const wall = this.cast(level, metres);
    if (wall) metres = Math.max(0, wall.distance - 0.1);
    const above = level.at(metres, new Vector3());
    const down = new Ray(above, new Vector3(0, -1, 0));
    const floor = this.cast(down, BUILD_METRES);
    return isFloor(floor) ? floor!.point : null;
  }

  /** Structures have their back to the player, and enemies look at them. */
  private placeTurn(kind: StructureKind) {
    const turn = this.mode === "top" ? this.topYaw : this.yaw;
    return this.ghostTurn + turn + (stanceOfEnemy(kind) ? Math.PI : 0);
  }

  private planThrow(kind: GrenadeKind) {
    const eye = this.mode === "walk" ? this.walkerEye() : this.eye;
    const { roundSpeed } = this.settings;
    return planFlight(kind, eye, this.lookDirection(), roundSpeed, (ray, far) =>
      this.cast(ray, far),
    );
  }

  /** A click or a tap, or the action button. */
  use() {
    const { tool } = this;
    if (!tool) return;
    if (isStructureKind(tool)) this.placeStructure(tool);
    else if (isHeld(tool) && this.mode === "walk") this.arsenal.tap();
    else if (tool === "gun") return;
    else if (isGrenadeKind(tool)) this.throwGrenade(tool);
    else if (tool === "remove") this.removePointed();
    else if (tool === "ping") this.ping();
    else if (tool === "ruler" || tool === "sight") {
      const hit = this.aimed();
      if (!hit) return;
      const enemy = tool === "sight" ? this.enemyNear(hit.point) : null;
      if (enemy) this.lookAs(enemy);
      else if (tool === "sight") {
        this.look(this.sight.isOn ? this.sight.stance : "stand", hit.point);
      } else {
        this.ruler.add(hit.point, this.castLook);
        this.measure();
      }
    } else {
      const hit = this.pointed();
      if (!hit) return;
      this.standAt(hit.point);
      this.setTool(null);
    }
    this.redraw();
  }

  /** Without what is in hand: it doesn't count twice. */
  private others() {
    const { all } = this.structures;
    return this.moving ? all.filter(({ id }) => id !== this.moving!.id) : all;
  }

  /** It wasn't put anywhere else. */
  private putBack() {
    if (!this.moving) return;
    this.moving = null;
    this.structures.lift(null);
    this.isChanged = true;
  }

  private placeStructure(kind: StructureKind) {
    const refusal = whyNotPlaced(this.others(), kind);
    if (refusal) return this.events.onNotice(refusal);
    const place = this.placeAhead(kind);
    if (!place) return this.events.onNotice("Здесь некуда поставить");
    const placed = {
      id: this.moving?.id ?? newId(),
      kind,
      at: place.toArray() as Vec3,
      turn: this.placeTurn(kind),
    };
    const over = overLimit([...this.others(), { ...placed, by: "" }]).find(
      ({ id }) => id === kind,
    );
    if (over && !this.moving) {
      const { label, limit, count } = over;
      this.events.onNotice(
        `${label}: уже ${count}, а в игре можно не больше ${limit}`,
      );
    }
    this.putUp(placed);
    if (this.moving) this.setTool(null);
  }

  /** What has the same id gives way to it. */
  private putUp({ id, kind, at, turn }: Omit<Placed, "by">) {
    const round = (value: number) => Math.round(value * 1000) / 1000;
    const placed = {
      id,
      kind,
      at: at.map(round) as Vec3,
      turn: round(turn % (Math.PI * 2)),
    };
    if (this.events.send({ t: "put", placed })) return;
    const mine = { ...placed, by: "" };
    this.recorder?.add({ t: "put", placed: mine });
    this.structures.add(mine);
    this.reportPlaced();
  }

  removePointed() {
    const thing = this.thingPointed();
    if (thing && "placed" in thing) this.removeThing(thing.placed.id);
    else this.events.onNotice("Наведите на постройку или врага");
  }

  private removeThing(id: string) {
    if (this.events.send({ t: "remove", id })) return;
    this.recorder?.add({ t: "remove", ids: [id] });
    this.structures.remove(id);
    this.effects.remove(id);
    this.reportPlaced();
  }

  /** What stands there comes before the smoke around it. */
  private thingPointed(): Thing | null {
    const isTop = this.mode === "top";
    const ray = this.pointerRay();
    const far = isTop ? 1000 : REACH_METRES;
    const wall = isTop
      ? null
      : castRay(this.world.collidersIn(this.around(ray, far)), ray, far);
    const reach = wall?.distance ?? far;
    let placed = this.structures.find(ray, reach);
    if (!placed && isTop) {
      const hit = this.pointed();
      placed = hit && this.enemyNear(hit.point);
    }
    if (placed) return { placed };
    const thrown = this.effects.find(ray, reach);
    return thrown && { thrown };
  }

  // --- The wheel of actions ---

  /** Returns whether there is something under the pointer to do anything with. */
  private startHold() {
    this.dropHold();
    const thing = this.replay ? null : this.thingPointed();
    if (!thing) return false;
    const timer = window.setTimeout(() => {
      this.openWheel({ kind: "actions", ...actionsFor(thing, this.mode) });
    }, HOLD_MS);
    this.hold = { thing, timer };
    return true;
  }

  private dropHold() {
    if (this.hold) window.clearTimeout(this.hold.timer);
    this.hold = null;
  }

  /** The button went up. Returns false if that was too soon for the wheel. */
  private endHold(isCancelled: boolean) {
    const { hold } = this;
    this.dropHold();
    if (!hold || this.toolWheel.kind !== "actions") return false;
    const chosen = this.toolWheel.letGo("actions");
    this.toolWheel.close();
    if (!isCancelled && chosen && isAction(chosen))
      this.act(chosen, hold.thing);
    this.redraw();
    return true;
  }

  private act(action: Action, thing: Thing) {
    if (this.watched || this.replay) return;
    if ("thrown" in thing) return this.actOnGrenade(action, thing.thrown);
    // Somebody may have changed it while the wheel was open.
    const { id } = thing.placed;
    const placed = this.structures.all.find((other) => other.id === id);
    if (!placed) return this.events.onNotice("Этого на карте уже нет");
    const { kind, at, turn } = placed;
    const stance = enemyAfter(action);
    if (stance) return this.putUp({ ...placed, kind: stance });
    switch (action) {
      case "act-move":
        this.takeInHand(kind, turn);
        this.moving = placed;
        this.structures.lift(id);
        this.isChanged = true;
        break;
      case "act-copy":
        this.takeInHand(kind, turn);
        break;
      case "act-left":
        this.putUp({ ...placed, turn: turn + BIG_TURN });
        break;
      case "act-right":
        this.putUp({ ...placed, turn: turn - BIG_TURN });
        break;
      case "act-face": {
        const me = this.mode === "walk" ? this.walker.position : this.eye;
        const facing = Math.atan2(at[0] - me.x, at[2] - me.z);
        this.putUp({ ...placed, turn: facing });
        break;
      }
      case "act-see":
        this.lookAs(placed);
        break;
      case "act-remove":
        this.removeThing(id);
        break;
    }
  }

  private actOnGrenade(action: Action, thrown: Throw) {
    switch (action) {
      case "act-again":
        this.launch({ ...thrown, id: newId() });
        break;
      case "act-copy":
        this.setTool(thrown.kind);
        break;
      case "act-remove":
        this.removeThing(thrown.id);
        break;
      case "act-origin": {
        const { eye, look } = originOf(thrown);
        const isNew = this.mode !== "walk";
        this.setMode("walk");
        this.standAt(eye.setY(eye.y - HEIGHTS.stand.eyes));
        this.yaw = Math.atan2(-look.x, -look.z);
        this.pitch = Math.asin(MathUtils.clamp(look.y, -1, 1));
        // To throw it again, a little different.
        this.setTool(thrown.kind);
        if (isNew) this.lock();
        break;
      }
    }
  }

  /** The next one would stand turned as this one. */
  private takeInHand(kind: StructureKind, turn: number) {
    this.setTool(kind);
    this.ghostTurn += turn - this.placeTurn(kind);
  }

  private around(ray: Ray, far: number) {
    return new Box3().setFromPoints([ray.origin, ray.at(far, new Vector3())]);
  }

  private throwGrenade(kind: GrenadeKind) {
    let thrown: Omit<Throw, "by">;
    if (this.mode === "top") {
      const hit = this.pointed();
      if (!hit) return;
      const to = hit.point.addScaledVector(hit.normal, 0.05).toArray();
      thrown = {
        id: newId(),
        kind,
        from: to,
        velocity: [0, 0, 0],
        to,
        flight: 0,
      };
    } else {
      const { from, velocity, end, seconds } = this.planThrow(kind);
      thrown = {
        id: newId(),
        kind,
        from: from.toArray(),
        velocity: velocity.toArray(),
        to: end.toArray(),
        flight: seconds,
      };
    }
    this.launch(thrown);
  }

  private launch(thrown: Omit<Throw, "by">) {
    const mine = { ...thrown, by: this.name };
    this.recorder?.add({ t: "throw", thrown: mine });
    this.effects.add(mine, performance.now() / 1000);
    this.events.send({ t: "throw", thrown });
  }

  ping() {
    const hit = this.aimed();
    if (!hit) return;
    const at = hit.point.toArray();
    if (this.events.send({ t: "ping", at })) return;
    this.recorder?.add({ t: "ping", at, by: this.name });
    this.addPing(hit.point, "Метка");
  }

  /** Pointing and measuring work further than building. */
  private aimed() {
    return this.mode === "top"
      ? this.pointed()
      : this.cast(this.pointerRay(), FAR_METRES);
  }

  private addPing(at: Vector3, by: string) {
    const until = performance.now() / 1000 + PING_SECONDS;
    this.pings.push({ id: `ping-${newId()}`, at, by, until });
    this.drawUntil = Math.max(this.drawUntil, until * 1000 + 100);
  }

  /**
   * As the game blinds: white for a moment, then dark, and slowly light again.
   * Not through a wall, and not those who have turned their back to it.
   */
  private flashScreen({ kind, to }: Throw) {
    if (effectOf(kind) !== "flash" || this.mode !== "walk") return;
    const { radius, seconds } = grenadeOf(kind);
    const eye = this.walkerEye();
    const way = new Vector3(...to).sub(eye);
    const distance = way.length();
    if (distance > radius) return;
    const ray = new Ray(eye, way.normalize());
    if (ray.direction.dot(this.lookDirection()) < 0) return;
    if (this.cast(ray, distance - 0.2)) return;
    const lasts = seconds * 1000 * (1 - (distance / radius) * 0.5);
    this.cover("background:#fff", [1, 0], 350);
    this.cover("background:#08090a", [0.94, 0.88, 0], lasts);
  }

  /** Over the whole picture, until it has faded. */
  private cover(style: string, opacity: number[], milliseconds: number) {
    const cover = document.createElement("div");
    cover.style.cssText = `position:absolute;inset:0;${style}`;
    this.overlay.append(cover);
    cover
      .animate({ opacity }, { duration: milliseconds, easing: "ease-in" })
      .finished.catch(() => {})
      .finally(() => cover.remove());
  }

  // --- Labels over the canvas ---

  private showLabels(labels: PlacedLabel[], camera: Camera) {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const shown = new Set<string>();
    for (const { id, at, text, colour } of labels) {
      const place = at.clone().project(camera);
      const isInFront = place.z > -1 && place.z < 1;
      if (!isInFront || Math.abs(place.x) > 1.1 || Math.abs(place.y) > 1.1) {
        continue;
      }
      shown.add(id);
      let label = this.labels.get(id);
      if (!label) {
        const element = document.createElement("div");
        element.className =
          "absolute top-0 left-0 rounded-xs bg-black/60 px-1.5 py-0.5 text-label-medium whitespace-nowrap text-white";
        this.overlay.append(element);
        label = { element, text: "" };
        this.labels.set(id, label);
      }
      if (label.text !== text) {
        label.element.textContent = text;
        label.element.style.boxShadow = `inset 0 -2px 0 ${colour}`;
        label.text = text;
      }
      const x = ((place.x + 1) / 2) * width;
      const y = ((1 - place.y) / 2) * height;
      label.element.style.transform = `translate(${x.toFixed(1)}px, ${(y - 14).toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const [id, { element }] of this.labels) {
      if (shown.has(id)) continue;
      element.remove();
      this.labels.delete(id);
    }
  }

  // --- What the page shows ---

  private reportScene() {
    const { ruler, sight, lead } = this;
    this.redraw();
    this.events.onScene({
      ruler: ruler.report,
      sight: sight.isOn
        ? { stance: sight.stance, isEnemy: sight.sector !== null }
        : null,
      lead: lead && { name: lead.name, isMe: lead.id === this.self.id },
      watched: this.watched,
    });
  }

  private reportPlaced() {
    this.isChanged = true;
    this.checkSightEnemy();
    this.redraw();
    this.events.onPlaced(this.structures.all);
  }

  private reportHud(time: number) {
    this.framesPerSecond = (this.frames * 1000) / (time - this.hudAt);
    this.frames = 0;
    this.hudAt = time;
    const { velocity, stance, position } = this.walker;
    this.events.onHud({
      at: (this.mode === "walk" ? position : this.focus()).toArray(),
      speed: this.mode === "walk" ? Math.hypot(velocity.x, velocity.z) : 0,
      stance,
      isWaiting: this.isWaiting,
      grip: this.ride
        ? "rope"
        : this.grip && this.grip.move !== "climb"
          ? (this.grip.move as "hang" | "ladder")
          : null,
      loaded: this.world.loaded,
      total: this.world.total,
      pending: this.world.pending,
      framesPerSecond: Math.round(this.framesPerSecond),
      heading: this.mode === "top" ? this.topYaw : this.yaw,
      recorded: this.recorder?.seconds ?? null,
      replay: this.replay && {
        time: this.replay.time,
        isPlaying: this.replay.isPlaying,
      },
    });
  }

  private redraw() {
    this.drawUntil = Math.max(
      this.drawUntil,
      performance.now() + KEEP_DRAWING_MS,
    );
  }

  private resize() {
    const { clientWidth, clientHeight } = this.canvas.parentElement!;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.renderer.setSize(clientWidth, clientHeight);
    this.perspective.aspect = clientWidth / clientHeight;
    this.perspective.updateProjectionMatrix();
    this.redraw();
  }

  // --- The keyboard, the mouse and touches ---

  private listen() {
    const { canvas } = this;
    const { signal } = this.abort;
    canvas.addEventListener("pointerdown", (e) => this.press(e), { signal });
    canvas.addEventListener("pointermove", (e) => this.drag(e), { signal });
    canvas.addEventListener("pointerup", (e) => this.release(e), { signal });
    canvas.addEventListener("pointercancel", (e) => this.release(e, true), {
      signal,
    });
    canvas.addEventListener(
      "pointerleave",
      () => {
        if (this.fingers.size === 0) this.pointer = null;
        this.redraw();
      },
      { signal },
    );
    canvas.addEventListener("wheel", (event) => this.wheel(event), {
      signal,
      passive: false,
    });
    canvas.addEventListener("contextmenu", (event) => event.preventDefault(), {
      signal,
    });
    canvas.addEventListener(
      "dblclick",
      (event) => {
        if (this.mode !== "top" || this.tool || this.watched) return;
        this.pointer = new Vector2(event.offsetX, event.offsetY);
        const hit = this.pointed();
        if (!hit) return;
        this.standAt(hit.point);
        this.setMode("walk");
      },
      { signal },
    );
    window.addEventListener("keydown", (event) => this.keyDown(event), {
      signal,
    });
    window.addEventListener("keyup", (event) => this.keyUp(event), {
      signal,
    });
    window.addEventListener(
      "beforeunload",
      (event) => {
        // Walking on while crouched is Ctrl+W, which closes the tab.
        if (this.isCrouchHeld) event.preventDefault();
      },
      { signal },
    );
    window.addEventListener(
      "blur",
      () => {
        this.letGoOfKeys();
        // Alt+Tab: it's let go in another window.
        this.isAltHeld = false;
        this.events.onLock(this.isLocked, false);
      },
      { signal },
    );
    document.addEventListener(
      "pointerlockchange",
      () => {
        const isLocked = document.pointerLockElement === canvas;
        if (isLocked) {
          this.pointer = null;
          this.refusals = 0;
          // Or Space would press the button that was clicked last.
          canvas.focus({ preventScroll: true });
        } else this.letGoOfKeys();
        this.events.onLock(isLocked, this.isAltHeld);
        if (isLocked && this.isAltHeld) this.unlock();
        if (!isLocked && this.isLockDue) this.lock();
        this.isLockDue = false;
      },
      { signal },
    );
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.events.onLoadError(-1);
      },
      { signal },
    );
  }

  private get isLocked() {
    return document.pointerLockElement === this.canvas;
  }

  private press(event: PointerEvent) {
    this.canvas.focus({ preventScroll: true });
    if (this.watched) return;
    if (this.toolWheel.kind) {
      const { chosen } = this.toolWheel;
      if (event.button === 0 && chosen) this.choose(chosen);
      this.toolWheel.close();
      return;
    }
    const isArmed = this.mode === "walk" && isWeapon(this.tool);
    if (this.isLocked) {
      const isInHands = this.mode === "walk" && isHeld(this.tool);
      if (event.button === 0 && isInHands) {
        this.arsenal.hands.isTrigger = true;
        this.arsenal.tap();
      } else if (event.button === 0) this.use();
      else if (event.button === 1) this.ping();
      else if (event.button === 2 && isArmed) this.arsenal.isAiming = true;
      else if (event.button === 2 && !this.startHold()) this.setTool(null);
      return;
    }
    this.canvas.setPointerCapture(event.pointerId);
    const point = new Vector2(event.offsetX, event.offsetY);
    this.fingers.set(event.pointerId, point);
    this.pointer = point.clone();
    if (this.fingers.size === 1) this.dragged = 0;
    if (event.button === 2 && isArmed) this.arsenal.isAiming = true;
    else if (event.button === 2) this.startHold();
  }

  /** Something on a wheel, except for actions: those have a thing they are for. */
  private choose(choice: Choice) {
    if (isAction(choice)) return;
    if (isScope(choice)) this.events.onScope(choice);
    else this.setTool(choice);
  }

  private drag(event: PointerEvent) {
    if (this.isLocked) {
      const { movementX, movementY, button, buttons } = event;
      // While one button is held, the browser tells of the others only here.
      const bit = [1, 4, 2][button];
      if (bit) {
        if (buttons & bit) this.press(event);
        else this.release(event);
        return;
      }
      if (this.toolWheel.kind) this.toolWheel.moveBy(movementX, movementY);
      else this.turn(movementX, movementY);
      return;
    }
    const point = new Vector2(event.offsetX, event.offsetY);
    const last = this.fingers.get(event.pointerId);
    this.pointer = point.clone();
    this.redraw();
    if (this.toolWheel.kind) {
      this.toolWheel.moveTo(point);
      if (last) this.fingers.set(event.pointerId, point);
      return;
    }
    if (!last) return;

    const change = point.clone().sub(last);
    this.dragged += change.length();
    // Then it is the map that is dragged.
    if (this.dragged > 4) this.dropHold();
    if (this.mode !== "top") {
      // Without catching the mouse a drag turns the view, the same as with a finger.
      if (this.dragged > 4) this.turn(-change.x * 1.6, -change.y * 1.6);
      this.fingers.set(event.pointerId, point);
      return;
    }

    if (this.fingers.size === 2) {
      const other = [...this.fingers].find(
        ([id]) => id !== event.pointerId,
      )![1];
      const before = last.clone().sub(other);
      const after = point.clone().sub(other);
      this.zoom(
        before.length() / Math.max(after.length(), 1),
        point.clone().add(other).multiplyScalar(0.5),
      );
      this.topYaw += Math.atan2(before.cross(after), before.dot(after));
    }
    const metres = this.metres / this.canvas.clientHeight / this.fingers.size;
    if (this.dragged > 4) this.pan(-change.x * metres, change.y * metres);
    this.fingers.set(event.pointerId, point);
  }

  private release(event: PointerEvent, isCancelled = false) {
    const wasHeld = this.hold !== null;
    const { arsenal } = this;
    const wasAiming = event.button === 2 && arsenal.isAiming;
    if (event.button === 0) arsenal.hands.isTrigger = false;
    if (event.button === 2) arsenal.isAiming = false;
    if (this.endHold(isCancelled)) {
      this.fingers.delete(event.pointerId);
      return;
    }
    if (wasHeld && this.isLocked && !isCancelled) this.setTool(null);
    if (!this.fingers.delete(event.pointerId) || isCancelled) return;
    const isClick = this.dragged <= 6 && this.fingers.size === 0;
    const isTouch = event.pointerType === "touch";
    if (isClick && event.button === 1) this.ping();
    if (isClick && event.button === 2 && !wasAiming) this.setTool(null);
    if (isClick && event.button === 0) {
      const isLooking = this.mode === "fly" || this.mode === "walk";
      if (isLooking && !isTouch && this.canLock) this.lock();
      else this.use();
    }
    if (isTouch) this.pointer = null;
  }

  private turn(right: number, down: number) {
    const { zoom } = this.arsenal;
    const speed = (LOOK_SPEED * this.settings.sensitivity) / zoom;
    this.yaw -= right * speed;
    this.pitch = MathUtils.clamp(
      this.pitch - down * speed,
      -MAX_PITCH,
      MAX_PITCH,
    );
  }

  private wheel(event: WheelEvent) {
    event.preventDefault();
    if (this.toolWheel.kind || this.watched) return;
    const direction = Math.sign(event.deltaY);
    if (this.mode === "walk" && this.arsenal.changeZoom(-direction)) return;
    const isTurning = this.tool && isStructureKind(this.tool);
    if (isTurning && (this.mode !== "top" || event.altKey)) {
      this.turnGhost(direction);
    } else if (this.mode === "top") {
      this.zoom(
        Math.exp(MathUtils.clamp(event.deltaY, -200, 200) * 0.0015),
        new Vector2(event.offsetX, event.offsetY),
      );
    }
  }

  private toggleWheel(kind: WheelKind) {
    if (this.toolWheel.kind === kind) return this.toolWheel.close();
    this.openWheel({ kind, ...WHEELS[kind] });
  }

  private openWheel(offer: Offer) {
    const { clientWidth, clientHeight } = this.canvas;
    this.toolWheel.open(offer, this.isLocked ? null : this.pointer, {
      x: clientWidth,
      y: clientHeight,
    });
  }

  /** Held, the key opens the wheel. Pressed for a moment it throws at once, as in the game. */
  private startThrow() {
    this.dropThrow();
    const { tool } = this;
    const hasLauncher = isWeapon(tool) && tool !== "gun";
    const kind = hasLauncher ? "rounds" : "grenades";
    if (this.mode === "top" || this.toolWheel.kind) {
      this.toggleWheel(kind);
      return;
    }
    this.throwTimer = window.setTimeout(() => {
      this.throwTimer = null;
      this.toggleWheel(kind);
    }, THROW_TAP_MS);
  }

  private dropThrow() {
    if (this.throwTimer === null) return false;
    window.clearTimeout(this.throwTimer);
    this.throwTimer = null;
    return true;
  }

  private throwAtOnce() {
    if (this.replay || this.watched || this.ride || this.grip) return;
    if (this.mode === "walk") {
      this.arsenal.hands.throwAtOnce(this.lastGrenade);
    } else this.throwGrenade(this.lastGrenade);
  }

  /** The same key puts it away again. */
  private takeOut(held: "gun" | GrenadeKind) {
    const isOut = this.tool === held;
    this.setTool(isOut ? null : held);
  }

  private holdCrouch() {
    if (this.grip?.move === "hang" || this.grip?.move === "ladder") {
      this.grip = null;
      return;
    }
    if (this.ride || this.grip) return;
    this.isCrouchHeld = true;
    this.isGettingUp = false;
    this.walker.setStance("crouch");
    if (this.isWarnedOfCtrl || document.fullscreenElement) return;
    this.isWarnedOfCtrl = true;
    this.events.onNotice(
      "Ctrl+W закрывает вкладку. Разверните карту на весь экран или приседайте на V",
    );
  }

  private letGoOfCrouch() {
    if (!this.isCrouchHeld) return;
    this.isCrouchHeld = false;
    this.isGettingUp = true;
  }

  private keyUp(event: KeyboardEvent) {
    const { code } = event;
    this.keys.delete(code);
    if (code.startsWith("Control")) this.letGoOfCrouch();
    if (code === "AltLeft" && this.isAltHeld) {
      event.preventDefault();
      this.isAltHeld = false;
      this.events.onLock(this.isLocked, false);
      if (this.isLocked) this.isLockDue = true;
      else this.lock();
    }
    if (code === "KeyG" && this.dropThrow()) return this.throwAtOnce();
    const wheel = WHEEL_KEYS[code];
    const isOpen = code === "KeyG" ? this.toolWheel.kind === "rounds" : false;
    const chosen = wheel && this.toolWheel.letGo(isOpen ? "rounds" : wheel);
    if (chosen) this.choose(chosen);
  }

  private letGoOfKeys() {
    this.dropHold();
    this.dropThrow();
    this.arsenal.letGo();
    this.keys.clear();
    this.letGoOfCrouch();
    this.toolWheel.close();
  }

  private keyDown(event: KeyboardEvent) {
    const { target, code } = event;
    const isElsewhere =
      target instanceof HTMLElement &&
      target !== this.canvas &&
      target.closest("input, select, textarea, dialog, [role=menu]");
    if (isElsewhere || event.metaKey) return;
    if (this.watched) {
      if (code === "Escape") this.watch(null);
      return;
    }
    const isLooking = this.mode === "fly" || this.mode === "walk";
    if (code === "AltLeft" && isLooking) {
      // Otherwise it opens the menu of the browser.
      event.preventDefault();
      if (event.repeat) return;
      this.isAltHeld = true;
      this.isLockDue = false;
      this.unlock();
      return;
    }
    if (event.altKey) return;
    if (event.ctrlKey && !code.startsWith("Control")) {
      // Crouched, all keys go on working. With a free mouse the browser keeps its own.
      const isOurs = this.isLocked || /^(Key[WASD]|Space)$/.test(code);
      if (this.mode !== "walk" || !isOurs) return;
      event.preventDefault();
    }
    // Shift+Tab still leaves the map, for those who go by the keyboard.
    const isOnMap = this.pointer !== null || target === this.canvas;
    if (code === "Tab" && (this.isLocked || (isOnMap && !event.shiftKey))) {
      event.preventDefault();
      if (!event.repeat) this.ping();
      return;
    }
    // A focused button takes these for itself.
    const isOnControl =
      target instanceof HTMLElement && target.closest("button, a");
    if (isOnControl && (code === "Space" || code === "Enter")) return;

    if (/^(Space|Arrow)/.test(code)) event.preventDefault();
    if (code === "Space" && this.mode === "walk") {
      // The press that gets up from the ground isn't a jump too, however long it is held.
      if (event.repeat) return;
      if (this.walker.stance === "prone" && !this.ride) {
        this.changeStance("prone");
        this.redraw();
        return;
      }
      this.isSpacePressed = true;
    }
    this.keys.add(code);
    this.redraw();
    if (event.repeat) return;

    const wheel = WHEEL_KEYS[code];
    if (wheel === "grenades") this.startThrow();
    else if (wheel === "scopes" && this.mode !== "walk") return;
    else if (wheel) this.toggleWheel(wheel);
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
    const picked = digit && MODES[Number(digit) - 1];
    if (picked && picked.id !== this.mode) {
      this.setMode(picked.id);
      this.lock();
    }
    if (digit === "4") this.takeOut(this.lastGrenade);
    if (digit === "5") this.takeOut("gun");
    if (digit === "6") this.takeOut(this.lastRound);
    switch (code) {
      case "ControlLeft":
      case "ControlRight":
        if (this.mode === "walk") this.holdCrouch();
        break;
      case "KeyV":
        if (this.mode === "walk") this.changeStance("crouch");
        break;
      case "KeyF":
        if (this.mode === "walk") this.useRope();
        break;
      case "KeyZ":
        if (this.mode === "walk") this.changeStance("prone");
        break;
      case "KeyR":
        if (this.tool === "gun") this.arsenal.reload();
        else this.turnGhost(event.shiftKey ? -1 : 1);
        break;
      case "KeyH":
        if (this.mode === "walk") this.isBeside = !this.isBeside;
        break;
      case "KeyX":
      case "Delete":
        this.removePointed();
        break;
      case "KeyL":
        this.setTool(this.tool === "ruler" ? null : "ruler");
        break;
      case "KeyI":
        if (this.stage.structures.enemies.length > 0) {
          this.events.onEnemyView();
        }
        break;
      case "KeyO":
        this.setTool(this.tool === "sight" ? null : "sight");
        break;
      case "Escape":
        this.setTool(null);
        break;
    }
  }
}
