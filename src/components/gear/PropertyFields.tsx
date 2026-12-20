import { RemoveButton } from "@/components/ui/RemoveButton";
import { TEXT_FIELD } from "@/components/ui/styles";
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
    <div className="grid grid-cols-1 gap-x-5 gap-y-1 medium:grid-cols-2">
      {listTotals(totals).map(({ id, label, value, unit, better }) => (
        <div key={id} data-total={id} className="flex items-center gap-1.5">
          <span
            title={label}
            className="line-clamp-2 min-w-0 flex-1 text-body-medium text-on-surface-variant"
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
          <RemoveButton
            label={`Убрать характеристику: ${label}`}
            disabled={disabled}
            onClick={() => onChange(withoutTotal(totals, id))}
          />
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
          className={`${TEXT_FIELD} h-8 w-full px-2`}
        >
          <option value="">Добавить характеристику…</option>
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
