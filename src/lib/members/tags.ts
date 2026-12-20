// Shared with client components: must not import server-only modules.

export const MAX_TAGS = 3;
export const MAX_TAG_LENGTH = 16;

/** Offered for everyone. Officers can also write their own. */
const PRESET_TAGS = [
  { label: "Бой", className: "bg-error-container text-on-error-container" },
  { label: "Ралик", className: "bg-info-container text-on-info-container" },
  {
    label: "Био",
    className: "bg-success-container text-on-success-container",
  },
];

export const sameTag = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

/** Full class strings, so Tailwind can detect them. */
export const tagClassName = (tag: string) =>
  PRESET_TAGS.find(({ label }) => label === tag)?.className ??
  "bg-surface-container-highest text-on-surface-variant";

export const hasTag = (tags: string[], tag: string) =>
  tags.some((other) => sameTag(other, tag));

/** Tidies what was typed. "бой" becomes the preset "Бой", so that it gets its colour. */
export function toTag(text: string) {
  const tag = text.trim().replace(/\s+/g, " ");
  return PRESET_TAGS.find(({ label }) => sameTag(label, tag))?.label ?? tag;
}

/** Leaves the list as it is if the tag is empty or already there. */
export function withTag(tags: string[], text: string) {
  const tag = toTag(text);
  return tag && !hasTag(tags, tag) ? [...tags, tag] : tags;
}

/** The presets, then whatever else is in use in the clan. */
export function knownTags(members: { tags: string[] }[]) {
  const presets = PRESET_TAGS.map(({ label }) => label);
  const all = members.flatMap(({ tags }) => tags).reduce(withTag, presets);
  const own = all.slice(presets.length);
  return [...presets, ...own.sort((a, b) => a.localeCompare(b, "ru"))];
}

/** Null if anything is wrong, so that a save never goes through by half. */
export function parseTags(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_TAGS) return null;
  let tags: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") return null;
    const tag = toTag(entry);
    if (!tag || tag.length > MAX_TAG_LENGTH) return null;
    tags = withTag(tags, tag);
  }
  return tags;
}
