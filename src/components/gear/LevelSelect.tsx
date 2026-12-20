import { TEXT_FIELD } from "@/components/ui/styles";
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
      className={`${TEXT_FIELD} h-8 w-17 flex-none px-1.5 font-mono`}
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
