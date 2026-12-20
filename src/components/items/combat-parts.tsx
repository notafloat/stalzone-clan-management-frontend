import type { ReactNode } from "react";
import { chip } from "@/components/ui/styles";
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

/** Something to add or open at a tap. */
export const CHIP = chip(false);

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-body-small text-on-surface-variant">{label}</span>
      {children}
    </div>
  );
}
