// Turns an item of EXBO's database into what its card in the game says about it.

export type StatTone = "good" | "bad" | "upgrade";
export type StatRow = { label: string; value: string; tone?: StatTone };
export type StatSection = { title: string; rows: StatRow[] };

export type ItemStats = {
  sections: StatSection[];
  /** For firearms, what "Показать все свойства" adds in the game. */
  details: StatSection[];
};

const TONES: Record<string, StatTone> = {
  "53C353": "good",
  C15252: "bad",
  F1AA21: "upgrade",
};

/** Shown elsewhere, the same for every item, or about one item rather than its kind. */
const HIDDEN_KEYS = [
  "core.tooltip.info.rank",
  "core.tooltip.info.category",
  "core.tooltip.info.durability",
  "core.tooltip.info.max_durability",
  "core.tooltip.info.base_price",
];
/** Its value counts what is inside, which is nothing here. */
const COUNTED_KEYS = [
  "stalker.tooltip.backpack.info.size",
  "weapon.tooltip.weapon.info.clip_size",
];
const LIMITS_TITLE = "Предел накопления";
/** What a container or backpack gives by itself follows its limits. */
const OWN_TITLE = "Без артефактов";

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null;
const nodesOf = (value: unknown): Node[] =>
  Array.isArray(value) ? value.filter(isNode) : [];

/** A text is either fixed or translated. Empty if it's neither. */
function textOf(value: unknown): string {
  if (!isNode(value)) return "";
  const text = isNode(value.lines) ? value.lines.ru : value.text;
  return typeof text === "string" ? text.trim() : "";
}

const keyOf = (value: unknown) => (isNode(value) ? String(value.key) : "");

const formatNumber = (value: number) =>
  value.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

function parseElement(element: Node): StatRow[] {
  if (element.type === "text") {
    return textOf(element.text)
      .split(/@|\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [, label, value] = line.match(/^(.+): ([xх][\d,]+)$/) ?? [];
        return label ? { label, value } : { label: line, value: "" };
      });
  }
  const name = element.name ?? element.key;
  const key = keyOf(name);
  const label = textOf(name);
  if (!label || HIDDEN_KEYS.includes(key)) return [];
  if (element.type === "key-value") {
    const value = textOf(element.value);
    return value ? [{ label, value }] : [];
  }
  if (element.type === "threshold") {
    return typeof element.limit === "number" && element.limit > 0
      ? [{ label, value: formatNumber(element.limit) }]
      : [];
  }
  const formatted = isNode(element.formatted) ? element.formatted : {};
  const value = isNode(formatted.value) ? formatted.value.ru : null;
  if (typeof value !== "string") return [];
  return [
    {
      label,
      value: COUNTED_KEYS.includes(key)
        ? value.replace(/^0\//, "")
        : value.replace(/^\[(.+); \1\]$/, "$1"),
      tone: TONES[String(formatted.valueColor)],
    },
  ];
}

const parseList = (block: Node): StatSection => {
  const elements = nodesOf(block.elements);
  const isLimits = elements.some(({ type }) => type === "threshold");
  return {
    title: isLimits ? LIMITS_TITLE : textOf(block.title),
    rows: elements.flatMap(parseElement),
  };
};

function parseBlock(block: Node): StatSection[] {
  if (block.type === "list") return [parseList(block)];
  if (block.type === "grouped") return nodesOf(block.compact).map(parseList);
  // Other texts are descriptions and the class of a container, which have no title.
  const title = block.type === "text" ? textOf(block.title) : "";
  return title
    ? [{ title: "", rows: [{ label: title, value: textOf(block.text) }] }]
    : [];
}

const hasRows = ({ rows }: StatSection) => rows.length > 0;

const isSameSection = (a: StatSection, b: StatSection) =>
  a.title === b.title && JSON.stringify(a.rows) === JSON.stringify(b.rows);

/** Sections without a title go on with the one before, as they do in the game. */
function joinUntitled(sections: StatSection[]): StatSection[] {
  const joined: StatSection[] = [];
  for (const section of sections.filter(hasRows)) {
    const last = joined.at(-1);
    if (last && !section.title && !last.title) last.rows.push(...section.rows);
    else joined.push({ ...section, rows: [...section.rows] });
  }
  return joined;
}

/** Null if it isn't an item. */
export function parseItemStats(item: unknown): ItemStats | null {
  if (!isNode(item) || !Array.isArray(item.infoBlocks)) return null;
  const blocks = nodesOf(item.infoBlocks);
  const sections = joinUntitled(blocks.flatMap(parseBlock));
  return {
    sections: sections.map((section, i) =>
      !section.title && sections[i - 1]?.title === LIMITS_TITLE
        ? { ...section, title: OWN_TITLE }
        : section,
    ),
    details: blocks
      .filter(({ type }) => type === "grouped")
      .flatMap(({ detailed }) => nodesOf(detailed).map(parseList))
      .filter(
        (section) =>
          hasRows(section) &&
          !sections.some((shown) => isSameSection(shown, section)),
      ),
  };
}
