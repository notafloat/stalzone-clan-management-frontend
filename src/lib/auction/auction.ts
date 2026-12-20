import { ARTEFACT_GRADES, CATEGORY_LABELS, gradeColor } from "@/lib/gear/gear";

/** An item of EXBO's item database, as the auction shows it. */
export type AuctionItem = {
  id: string;
  /** EXBO's category, such as "artefact/gravity". */
  category: string;
  name: string;
  rank: string;
};

/** A lot as the page shows it. Prices are for all of it. */
export type AuctionLot = {
  amount: number;
  /** What it would sell for now by bidding. Null if it can only be bought out. */
  bid: number | null;
  /** Null if it can't be bought out. */
  buyoutPrice: number | null;
  endTime: string;
  quality: number | null;
  /** Null if it isn't upgraded, or can't be. */
  level: number | null;
};

export const levelOf = ({ level }: AuctionLot) => level ?? 0;

/** A day in Moscow time. Quality is null for all of them together. */
export type AuctionDay = {
  day: string;
  quality: number | null;
  /** Of the price for one. */
  median: number;
  min: number;
  sales: number;
  amount: number;
};

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export const isArtefact = ({ category }: { category: string }) =>
  category.startsWith("artefact/");

/** The API's grades, 0 to 5, are the game's colours. */
export const QUALITIES = ARTEFACT_GRADES.map(({ id, label }, quality) => ({
  quality,
  label,
  color: gradeColor(id),
}));

export const qualityLabel = (quality: number | null) =>
  quality === null ? "" : (QUALITIES[quality]?.label ?? `${quality}`);

/** Prices are whole roubles, but a bullet costs a fraction of one, so small prices keep digits. */
export function formatPrice(value: number) {
  const size = Math.abs(value);
  if (size > 0 && size < 1) {
    return value.toLocaleString("ru-RU", { maximumSignificantDigits: 2 });
  }
  return value.toLocaleString("ru-RU", {
    maximumFractionDigits: size < 100 ? 2 : 0,
  });
}

/** "1,2 млн", "35 тыс.": for axis ticks, where space is short. */
export function formatShortPrice(value: number) {
  if (Math.abs(value) >= 1e6) {
    return `${(value / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} млн`;
  }
  if (Math.abs(value) >= 1e4) {
    return `${(value / 1e3).toLocaleString("ru-RU", { maximumFractionDigits: 0 })} тыс.`;
  }
  return formatPrice(value);
}

/** The rest of the game's classes. Weapons and armour are named as on the gear page. */
const GROUP_LABELS: Record<string, string> = {
  "armor/device": "Устройства",
  "attachment/accessory": "Жетоны и брелоки",
  "attachment/barrel": "Дульные устройства",
  "attachment/collimator_sights": "Прицелы",
  "attachment/forend": "Цевья",
  "attachment/handgrips": "Рукоятки на цевьё",
  "attachment/mag": "Магазины",
  "attachment/other": "Подствольные и прочее",
  "attachment/pistol_handle": "Пистолетные рукоятки",
  "other/skins": "Скины",
  "supply/drink": "Напитки",
  "supply/food": "Еда",
  "supply/medicine": "Медицина",
  "weapon/melee": "Ближний бой",
  armor: "Броня",
  artefact: "Артефакты",
  attachment: "Обвесы",
  backpacks: "Рюкзаки",
  bullet: "Патроны",
  containers: "Контейнеры",
  device: "Устройства",
  grenade: "Гранаты",
  medicine: "Медицина",
  misc: "Разное",
  other: "Прочее",
  weapon: "Оружие",
  weapon_modules: "Модули оружия",
};

export function auctionCategoryLabel(category: string) {
  const group = category.split("/")[0];
  const label = CATEGORY_LABELS[category];
  if (label && group === "artefact") return `Артефакты · ${label}`;
  return label ?? GROUP_LABELS[category] ?? GROUP_LABELS[group] ?? category;
}
