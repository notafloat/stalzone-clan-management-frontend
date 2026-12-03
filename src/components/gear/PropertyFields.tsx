import {
  formatTotal,
  totalClassName,
  isPropertyId,
  listTotals,
  MAX_TOTAL,
  PROPERTIES,
  withoutTotal,
  type Totals,
} from "@/lib/gear/properties";
import { NumberInput } from "./NumberInput";

/** What the artefacts in a container add up to, to be corrected by hand. */
export function PropertyFields({
  container,
  totals,
  disabled,
  onChange,
}: {
  container: string;
  totals: Totals;
  disabled?: boolean;
  onChange: (totals: Totals) => void;
}) {
  const missing = PROPERTIES.filter(({ id }) => totals[id] === undefined);
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-1 min-[560px]:grid-cols-2">
      {listTotals(totals).map(({ id, label, value, unit, better }) => (
        <div key={id} data-total={id} className="flex items-center gap-1.5">
          <span
            title={label}
            className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-tight text-ink-soft"
          >
            {label}
          </span>
          <NumberInput
            label={`${label}: ${container}`}
            text={formatTotal(value, unit)}
            max={MAX_TOTAL}
            disabled={disabled}
            onChange={(next) =>
              next !== null && onChange({ ...totals, [id]: next })
            }
            className={`w-21 ${totalClassName(value, better)}`}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label={`Убрать характеристику: ${label}`}
            title="Убрать"
            onClick={() => onChange(withoutTotal(totals, id))}
            className="size-6 flex-none cursor-pointer rounded-md border-0 bg-transparent text-[12px] text-muted hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            ✕
          </button>
        </div>
      ))}
      {missing.length > 0 && (
        <select
          value=""
          disabled={disabled}
          aria-label={`Добавить характеристику: ${container}`}
          onChange={({ target: { value: id } }) =>
            isPropertyId(id) && onChange({ ...totals, [id]: 0 })
          }
          className="h-8 w-full rounded-md border border-dashed border-edge-213 bg-surface px-2 text-[13px] text-muted outline-none focus:border-ink disabled:opacity-50"
        >
          <option value="">Добавить характеристику</option>
          {missing.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
