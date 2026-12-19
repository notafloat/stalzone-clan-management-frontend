import type { StatRow } from "./item-stats";

/** Each grade above white adds this many percent of a property's nominal value. */
const STEP = 15;

/**
 * Percent of the nominal value, by grade from 0 to 5. The game's item database only has the
 * white one; the rest are what players have worked out: stalcraftmeta.com/guides.
 */
export const qualityRange = (quality: number) => ({
  from: quality === 0 ? 85 : 100 + STEP * (quality - 1),
  to: 100 + STEP * quality,
});

export const MIN_PERCENT = 85;
export const MAX_PERCENT = qualityRange(5).to;

/** The grade of an exact percentage. 115% is still green, anything above it blue. */
export const gradeOfPercent = (percent: number) =>
  Math.max(0, Math.ceil((percent - 100) / STEP));

/** "137,5" or "137.5 %". Null if it isn't a percentage an artefact can have. */
export function parsePercent(text: string) {
  const match = text.trim().match(/^(\d{1,3}(?:[.,]\d+)?)\s*%?$/);
  const percent = match ? Number(match[1].replace(",", ".")) : NaN;
  return percent >= MIN_PERCENT && percent <= MAX_PERCENT ? percent : null;
}

const format = (value: number) =>
  value.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

/**
 * A row of a white artefact's card as it is at another grade. Good properties grow with it. Harmful
 * ones start over within each grade, so their range is the same for all. How the few neutral ones
 * change isn't known, so they are marked as a white artefact's.
 */
export function rowAtQuality(row: StatRow, quality: number): StatRow {
  const { range, tone } = row;
  if (quality === 0 || !range || tone === "bad") return row;
  if (tone !== "good") return { ...row, label: `${row.label} (у белого)` };

  const { from, to } = qualityRange(quality);
  const nominal = Math.max(Math.abs(range.min), Math.abs(range.max));
  const sizes = [(nominal * from) / 100, (nominal * to) / 100];
  // "[-43,2; -36,72]" starts with the bigger one.
  if (Math.abs(range.min) > Math.abs(range.max)) sizes.reverse();
  // The game's own signs and units stay.
  let i = 0;
  return {
    ...row,
    value: row.value.replace(/\d[\d,]*/g, (text) =>
      i < sizes.length ? format(sizes[i++]) : text,
    ),
  };
}

/**
 * A row of a white artefact's card as it is at an exact percentage: one value instead of a range.
 * Harmful properties go from 85% to 100% of the nominal value within each grade. That they do so
 * evenly is an assumption, so they are marked as approximate.
 */
export function rowAtPercent(row: StatRow, percent: number): StatRow {
  const { range, tone } = row;
  if (!range || !tone) return rowAtQuality(row, gradeOfPercent(percent));

  const nominal = Math.max(Math.abs(range.min), Math.abs(range.max));
  const grade = gradeOfPercent(percent);
  const isEstimate = tone === "bad" && grade > 0;
  const share = isEstimate
    ? MIN_PERCENT + percent - qualityRange(grade).from
    : percent;
  // Either end of "[+1,62%; +1,9%]" has the sign and the unit.
  const [end] = row.value.replace(/^\[|\]$/g, "").split("; ");
  const value = end.replace(/\d[\d,]*/, format((nominal * share) / 100));
  return { ...row, value: isEstimate ? `≈ ${value}` : value };
}
