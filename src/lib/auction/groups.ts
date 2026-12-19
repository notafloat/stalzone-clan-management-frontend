import { auctionCategoryLabel, type AuctionItem } from "./auction";

/** The item directory's sections, with EXBO's categories or their first parts. */
export const ITEM_GROUPS = [
  { id: "artefacts", label: "Артефакты", categories: ["artefact"] },
  { id: "weapons", label: "Оружие", categories: ["weapon"] },
  { id: "armor", label: "Броня", categories: ["armor"] },
  {
    id: "containers",
    label: "Контейнеры и рюкзаки",
    categories: ["containers", "backpacks"],
  },
  {
    id: "attachments",
    label: "Обвесы",
    categories: ["attachment", "weapon_modules"],
  },
  { id: "ammo", label: "Патроны и гранаты", categories: ["bullet", "grenade"] },
  {
    id: "supplies",
    label: "Медицина и еда",
    categories: ["supply", "medicine"],
  },
  { id: "misc", label: "Разное", categories: ["misc", "device"] },
  { id: "other", label: "Прочее", categories: ["other"] },
] as const;

export type ItemGroup = (typeof ITEM_GROUPS)[number];

export const isInGroup = ({ category }: AuctionItem, group: ItemGroup) =>
  group.categories.some((name) => name === category.split("/")[0]);

/** The classes a group's items have, each label once, as some categories share one. */
export const classesOf = (items: AuctionItem[]) =>
  [...new Set(items.map(({ category }) => classLabel(category)))].sort((a, b) =>
    a.localeCompare(b, "ru"),
  );

/** Within a group, so "Гравитационные" rather than "Артефакты · Гравитационные". */
export const classLabel = (category: string) =>
  auctionCategoryLabel(category).replace(/^Артефакты · /, "");
