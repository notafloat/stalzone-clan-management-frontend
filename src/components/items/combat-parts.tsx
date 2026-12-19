import type { ReactNode } from "react";
import type { PlayerGear } from "@/lib/gear/gear";
import type { PropertyId } from "@/lib/gear/properties";

export type OwnGear = Pick<
  PlayerGear,
  | "id"
  | "kind"
  | "category"
  | "name"
  | "rank"
  | "level"
  | "totals"
  | "artefacts"
>;

/** What decides how long someone survives, and what each of it is called in a container's totals. */
export const SURVIVAL: { id: PropertyId; label: string; unit: string }[] = [
  { id: "bullet_dmg_factor", label: "Пулестойкость", unit: "" },
  { id: "health_bonus", label: "Живучесть", unit: "%" },
  { id: "artefakt_heal", label: "Периодическое лечение", unit: "%" },
  { id: "regeneration_bonus", label: "Регенерация здоровья", unit: "%" },
  { id: "heal_efficiency", label: "Эффективность лечения", unit: "%" },
  { id: "stopping_protection", label: "Стойкость", unit: "%" },
  { id: "tear_dmg_factor", label: "Защита от разрыва", unit: "" },
];

export const format = (value: number, digits = 1) =>
  value.toLocaleString("ru-RU", { maximumFractionDigits: digits });

export const formatSeconds = (value: number | null) =>
  value === null ? "никогда" : `${format(value, value < 10 ? 2 : 1)} с`;

/** With a plus too. */
export const signed = (value: number) =>
  value.toLocaleString("ru-RU", {
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });

export const CHIP =
  "flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-solid border-line bg-surface px-2 py-1 text-left text-[13px] text-ink-soft hover:bg-hover";

export const REMOVE =
  "flex size-7 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[16px] text-muted hover:bg-hover hover:text-ink";

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[12.5px] text-muted">{label}</span>
      {children}
    </div>
  );
}
