// Shared with client components: must not import server-only modules.
import type { Totals } from "./properties";

export type GearKind =
  "armor" | "weapon" | "melee" | "container" | "backpack" | "artefact";

/** What players own one by one. Artefacts are listed with the container or backpack they are in. */
export const GEAR_KINDS: { id: GearKind; label: string }[] = [
  { id: "armor", label: "Броня" },
  { id: "weapon", label: "Оружие" },
  { id: "melee", label: "Ближний бой" },
  { id: "container", label: "Контейнеры" },
  { id: "backpack", label: "Рюкзаки и сумки" },
];

export const MAX_GEAR_LEVEL = 15;

/** Nothing else has an upgrade level in the game. */
export const canUpgrade = (kind: GearKind) =>
  kind === "armor" || kind === "weapon";

export const holdsArtefacts = (kind: GearKind) =>
  kind === "container" || kind === "backpack";

/** More than any container has room for. */
export const MAX_ARTEFACTS = 10;

/** The game writes names in these colours, by an item's rank or an artefact's grade. */
const GAME_COLORS = {
  white: "var(--md-sys-color-outline)",
  green: "oklch(0.72 0.16 145)",
  blue: "oklch(0.62 0.15 275)",
  magenta: "oklch(0.62 0.2 330)",
  red: "oklch(0.64 0.22 20)",
  yellow: "oklch(0.82 0.16 90)",
};

/** Lowest first. */
export const ARTEFACT_GRADES = [
  { id: "white", label: "Белый" },
  { id: "green", label: "Зелёный" },
  { id: "blue", label: "Синий" },
  { id: "magenta", label: "Розовый" },
  { id: "red", label: "Красный" },
  { id: "yellow", label: "Жёлтый" },
] as const;

export type ArtefactGrade = (typeof ARTEFACT_GRADES)[number]["id"];

/** An artefact in a container, as it's saved. */
export type ArtefactEntry = {
  itemId: string;
  level: number;
  grade: ArtefactGrade;
};

export type Artefact = ArtefactEntry & { name: string };

/** While it's being entered. Null is a level that still has to be chosen. */
export type DraftArtefact = Omit<Artefact, "level"> & { level: number | null };

export const gradeColor = (grade: ArtefactGrade) => GAME_COLORS[grade];

export type GearItem = {
  /** EXBO's own code for the item. */
  id: string;
  kind: GearKind;
  /** EXBO's category, such as "weapon/pistol". */
  category: string;
  name: string;
  rank: string;
};

/** "game" is the history of operations, which is the only equipment the game's API shows. */
export type GearSource = "game" | "screenshot" | "manual";

export type CatalogItem = GearItem & {
  /** Names the game shows instead when the item has a skin. */
  aliases: string[];
};

export type PlayerGear = GearItem & {
  level: number;
  /** What is in it, for containers and backpacks. */
  artefacts: Artefact[];
  totals: Totals;
  source: GearSource;
  confirmedAt: Date;
  /** The nickname of whoever confirmed it last. Null while only the game has shown it. */
  confirmedBy: string | null;
};

/** What was seen in an operation can be sold or rebuilt since, so a person has to confirm it. */
export const isConfirmed = ({ source }: PlayerGear) => source !== "game";

const KIND_BY_GROUP: Record<string, GearKind> = {
  armor: "armor",
  weapon: "weapon",
  containers: "container",
  backpacks: "backpack",
  artefact: "artefact",
};

/** Null for everything that isn't tracked, such as detectors, bullets and medicine. */
export function gearKind(category: string): GearKind | null {
  if (category === "armor/device") return null;
  if (category === "weapon/melee") return "melee";
  return KIND_BY_GROUP[category.split("/")[0]] ?? null;
}

/** The classes as item cards in the game name them. */
export const CATEGORY_LABELS: Record<string, string> = {
  "armor/clothes": "Одежда",
  "armor/combat": "Боевые",
  "armor/combined": "Комбинированные",
  "armor/scientist": "Научные",
  "artefact/biochemical": "Биохимические",
  "artefact/electrophysical": "Электрофизические",
  "artefact/gravity": "Гравитационные",
  "artefact/other_arts": "Прочие",
  "artefact/thermal": "Термические",
  "weapon/assault_rifle": "Автоматы",
  "weapon/heavy": "Прочее вооружение",
  "weapon/machine_gun": "Пулемёты",
  "weapon/pistol": "Пистолеты",
  "weapon/shotgun_rifle": "Дробовики и ружья",
  "weapon/sniper_rifle": "Снайперские винтовки",
  "weapon/submachine_gun": "Пистолеты-пулемёты",
};

/** Lowest first. */
export const GEAR_RANKS = [
  { id: "DEFAULT", label: "Отмычка", color: GAME_COLORS.white },
  { id: "RANK_NEWBIE", label: "Новичок", color: GAME_COLORS.green },
  { id: "RANK_STALKER", label: "Сталкер", color: GAME_COLORS.blue },
  { id: "RANK_VETERAN", label: "Ветеран", color: GAME_COLORS.magenta },
  { id: "RANK_MASTER", label: "Мастер", color: GAME_COLORS.red },
  { id: "RANK_LEGEND", label: "Легенда", color: GAME_COLORS.yellow },
];

export const rankOrder = (rank: string) =>
  GEAR_RANKS.findIndex(({ id }) => id === rank);

/** Best first: the highest level, then the highest rank, then the one confirmed last. */
export const compareGear = (a: PlayerGear, b: PlayerGear) =>
  b.level - a.level ||
  rankOrder(b.rank) - rankOrder(a.rank) ||
  b.confirmedAt.getTime() - a.confirmedAt.getTime() ||
  a.name.localeCompare(b.name, "ru");

/** "Бронескелет «Альбатрос-Штурмовик»" is just "Альбатрос-Штурмовик" to players. Weapons keep their full names. */
export const shortGearName = ({ kind, name }: GearItem) =>
  kind === "weapon" || kind === "melee"
    ? name
    : (name.match(/«([^»]+)»/)?.[1] ?? name);

/** "+15", or nothing for what can't be upgraded. */
export const formatLevel = (kind: GearKind, level: number) =>
  canUpgrade(kind) ? `+${level}` : "";

export const SOURCE_LABELS: Record<GearSource, string> = {
  game: "операция",
  screenshot: "скриншот",
  manual: "вручную",
};

export const rankColor = (rank: string) =>
  (GEAR_RANKS.find(({ id }) => id === rank) ?? GEAR_RANKS[0]).color;

export const rankLabel = (rank: string) =>
  GEAR_RANKS.find(({ id }) => id === rank)?.label ?? "";

export const gearIconPath = ({
  category,
  id,
}: Pick<GearItem, "category" | "id">) => `/api/gear/icons/${category}/${id}`;

/** Raise it when `ItemStats` changes: browsers keep the answers for a day. */
const STATS_VERSION = 2;

/** Any item of the game, at an upgrade level if it has them. */
export const itemStatsPath = (
  { category, id }: Pick<GearItem, "category" | "id">,
  level = 0,
) => `/api/gear/stats/${category}/${id}?level=${level}&v=${STATS_VERSION}`;

export const gearStatsPath = (item: PlayerGear) =>
  itemStatsPath(item, item.level);

/** A category added to the game later still gets a label, only a less exact one. */
export const categoryLabel = ({ kind, category }: GearItem) =>
  CATEGORY_LABELS[category] ??
  GEAR_KINDS.find(({ id }) => id === kind)?.label ??
  category;
