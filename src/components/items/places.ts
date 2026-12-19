import type { Place } from "@/lib/gear/compare";

/** How a value compares with the others. The best is bold too, so as not to go by colour alone. */
export const PLACES: Record<Place, { label: string; className: string }> = {
  best: { label: "лучшее", className: "bg-place-best font-bold text-ink" },
  middle: { label: "среднее", className: "bg-place-middle text-ink" },
  worst: { label: "худшее", className: "bg-place-worst text-ink" },
};
