// The rifle and the sights, with the numbers of the game's public item database:
// https://github.com/EXBO-Studio/stalzone-database

/** АК-74М without any parts. Seconds, metres and degrees. */
export const GUN = {
  label: "АК-74М",
  shotEvery: 60 / 650,
  magazine: 30,
  /** With an empty magazine, and with rounds left in it. */
  reload: 3,
  reloadLoaded: 2.5,
  draw: 1,
  aim: 0.2,
  metres: 130,
  spread: 0.4,
  hipSpread: 3,
  kick: { up: 0.72, side: 0.18 },
  /** Times the kick of the first shot, and what each one after the fifth adds. */
  firstKick: 2,
  kickGrowth: 0.05,
  growsAfter: 5,
  spreadOf: { moving: 1.4, jumping: 2, prone: 0.8 },
  kickOf: { stand: 1, crouch: 0.875, prone: 0.75 },
} as const;

/** How the picture in it looks: only the sights of the gun, a red dot, or a tube. */
type ScopeLook = "iron" | "dot" | "tube";

type ScopeInfo = {
  id: `scope-${string}`;
  label: string;
  look: ScopeLook;
  /** More than one can be switched while aiming. */
  zooms: readonly number[];
};

export const SCOPES = [
  { id: "scope-none", label: "Без прицела", look: "iron", zooms: [1] },
  { id: "scope-kobra", label: "«Кобра»", look: "dot", zooms: [1] },
  { id: "scope-panorama", label: "«Панорама»", look: "dot", zooms: [1.5] },
  { id: "scope-pk01", label: "ПК-01(Т/З)", look: "dot", zooms: [2] },
  { id: "scope-bering", label: "«Bering»", look: "dot", zooms: [3] },
  { id: "scope-pso", label: "ПСО", look: "tube", zooms: [4] },
  { id: "scope-steiner", label: "Steiner", look: "tube", zooms: [4, 6] },
  { id: "scope-azimut", label: "«Азимут»", look: "tube", zooms: [6, 8] },
] as const satisfies readonly ScopeInfo[];

export type ScopeId = (typeof SCOPES)[number]["id"];

export const scopeOf = (id: ScopeId): ScopeInfo =>
  SCOPES.find((scope) => scope.id === id)!;

export const formatZooms = (zooms: readonly number[]) =>
  zooms.map((zoom) => `×${zoom.toLocaleString("ru-RU")}`).join(" / ");
