import type { Place } from "@/lib/gear/compare";

/** How a value compares with the others. The best is bold too, so as not to go by colour alone. */
export const PLACES: Record<Place, { label: string; className: string }> = {
  best: {
    label: "лучшее",
    className: "bg-place-best font-bold text-on-surface",
  },
  middle: { label: "среднее", className: "bg-place-middle text-on-surface" },
  worst: { label: "худшее", className: "bg-place-worst text-on-surface" },
};
