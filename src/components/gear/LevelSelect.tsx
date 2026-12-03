import { MAX_GEAR_LEVEL } from "@/lib/gear/gear";

const LEVELS = Array.from({ length: MAX_GEAR_LEVEL + 1 }, (_, level) => level);

/** An upgrade level. Null is one that still has to be chosen. */
export function LevelSelect({
  name,
  level,
  disabled,
  onChange,
}: {
  name: string;
  level: number | null;
  disabled?: boolean;
  onChange: (level: number) => void;
}) {
  return (
    <select
      value={level ?? ""}
      disabled={disabled}
      aria-label={`Уровень: ${name}`}
      aria-invalid={level === null}
      onChange={(event) => onChange(Number(event.target.value))}
      className={`h-8 w-17 flex-none rounded-md border border-solid bg-surface px-1.5 font-jetbrains-mono text-[13px] text-ink outline-none focus:border-ink disabled:opacity-50 ${level === null ? "border-tone-amber-58" : "border-edge-217"}`}
    >
      {level === null && <option value="">+?</option>}
      {LEVELS.map((value) => (
        <option key={value} value={value}>
          +{value}
        </option>
      ))}
    </select>
  );
}
