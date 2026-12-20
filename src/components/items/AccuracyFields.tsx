import { NumberInput } from "@/components/gear/NumberInput";
import { FilterChip } from "@/components/ui/FilterChip";
import type { Accuracy } from "@/lib/gear/combat";
import { Field, format } from "./combat-parts";

type Share = Exclude<keyof Accuracy, "plate">;

/** The first three are shares of shots the players' calculator uses: stalcraftmeta.com/guides/ttk-calculator-guide */
const PRESETS: { label: string; shares: Record<Share, number> }[] = [
  { label: "Слабый", shares: { head: 10, body: 50, limbs: 15, miss: 25 } },
  { label: "Средний", shares: { head: 30, body: 35, limbs: 15, miss: 20 } },
  { label: "Меткий", shares: { head: 70, body: 10, limbs: 10, miss: 10 } },
  { label: "Все в голову", shares: { head: 100, body: 0, limbs: 0, miss: 0 } },
  { label: "Все в тело", shares: { head: 0, body: 100, limbs: 0, miss: 0 } },
  {
    label: "Все в конечности",
    shares: { head: 0, body: 0, limbs: 100, miss: 0 },
  },
];
export const DEFAULT_ACCURACY: Accuracy = { ...PRESETS[1].shares, plate: 100 };

const SHARES: { id: Share; label: string }[] = [
  { id: "head", label: "Голова" },
  { id: "body", label: "Тело" },
  { id: "limbs", label: "Конечности" },
  { id: "miss", label: "Промахи" },
];

const toPercent = (value: number | null) =>
  Math.min(100, Math.max(0, value ?? 0));

/** Where shots land, and how many don't. */
export function AccuracyFields({
  accuracy,
  hasPlate,
  onChange,
}: {
  accuracy: Accuracy;
  hasPlate: boolean;
  onChange: (accuracy: Accuracy) => void;
}) {
  const sum = SHARES.reduce((all, { id }) => all + accuracy[id], 0);
  const field = (id: keyof Accuracy, label: string) => (
    <div key={id} className="flex items-center gap-1.5">
      <span className="min-w-0 flex-1 text-body-medium text-on-surface-variant">
        {label}
      </span>
      <NumberInput
        label={`${label}, процент выстрелов`}
        text={`${format(accuracy[id], 2)}%`}
        max={100}
        onChange={(value) => onChange({ ...accuracy, [id]: toPercent(value) })}
        className="w-18 text-on-surface"
      />
    </div>
  );

  return (
    <Field label="Куда попадают выстрелы">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(({ label, shares }) => (
          <FilterChip
            key={label}
            isSelected={SHARES.every(({ id }) => shares[id] === accuracy[id])}
            onClick={() => onChange({ ...accuracy, ...shares })}
          >
            {label}
          </FilterChip>
        ))}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-x-5 gap-y-1">
        {SHARES.map(({ id, label }) => field(id, label))}
        {field("plate", "Из попаданий в тело — в пластину")}
      </div>
      <span role="status" className="text-body-small text-on-surface-variant">
        {sum === 0
          ? "Укажите хотя бы один процент."
          : sum !== 100 &&
            `Вместе ${format(sum, 2)}%, считаю это за все выстрелы. `}
        {!hasPlate && "Процент в пластину важен, только если она выбрана."}
      </span>
    </Field>
  );
}
