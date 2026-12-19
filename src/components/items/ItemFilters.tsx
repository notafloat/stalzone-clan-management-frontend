"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import {
  browseHref,
  parsePrice,
  SALES_FILTERS,
  SORT_LABELS,
  type Browse,
  type ItemSort,
} from "@/lib/auction/browse";

const FIELD =
  "h-8 rounded-[5px] border border-solid bg-surface text-[13px] text-ink";

/** The sort and filters of a list of items. They are kept in the address. */
export function ItemFilters({
  basePath,
  browse: shown,
  sorts,
  ranks,
  hasPrices = false,
}: {
  basePath: string;
  browse: Browse;
  /** The default first. */
  sorts: ItemSort[];
  ranks: { id: string; label: string }[];
  /** Whether to filter by price and sales too. */
  hasPrices?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // What was chosen last, though its list may still be on the way: the next choice adds to it.
  const [browse, setBrowse] = useOptimistic(shown);

  /** Empties the price fields even of what isn't a price, and so isn't in the address. */
  const [resets, setResets] = useState(0);

  function apply(change: Partial<Browse>) {
    startTransition(() => {
      setBrowse({ ...browse, ...change });
      router.replace(browseHref(basePath, browse, change), { scroll: false });
    });
  }

  const hasFilters =
    browse.rank !== null ||
    browse.sales !== null ||
    browse.from !== null ||
    browse.to !== null;

  return (
    <div
      aria-busy={isPending}
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${isPending ? "opacity-60" : ""}`}
    >
      <Select
        label="Сортировка"
        value={browse.sort ?? sorts[0]}
        options={sorts.map((id) => ({ id, label: SORT_LABELS[id] }))}
        onChange={(sort) =>
          apply({ sort: sort === sorts[0] ? null : (sort as ItemSort) })
        }
      />
      {(ranks.length > 1 || browse.rank) && (
        <Select
          label="Ранг"
          value={browse.rank ?? ""}
          options={[
            { id: "", label: "Любой" },
            ...ranks.map(({ id, label }) => ({
              id,
              // EXBO's list doesn't tell these two apart.
              label: id === "DEFAULT" ? `${label} или без ранга` : label,
            })),
          ]}
          onChange={(rank) => apply({ rank: rank || null })}
        />
      )}
      {hasPrices && (
        <>
          <Select
            label="Продажи"
            value={browse.sales ?? ""}
            options={[{ id: "", label: "Любые" }, ...SALES_FILTERS]}
            onChange={(sales) => apply({ sales: sales || null })}
          />
          <div
            key={resets}
            className="flex items-center gap-2 text-[12.5px] text-muted"
          >
            Цена за шт.
            <PriceField
              label="Цена от"
              placeholder="от"
              value={browse.from}
              onChange={(from) => apply({ from })}
            />
            <PriceField
              label="Цена до"
              placeholder="до"
              value={browse.to}
              onChange={(to) => apply({ to })}
            />
          </div>
        </>
      )}
      {hasFilters && (
        <button
          type="button"
          onClick={() => {
            setResets(resets + 1);
            apply({ rank: null, sales: null, from: null, to: null });
          }}
          className="h-8 cursor-pointer border-0 bg-transparent p-0 text-[12.5px] text-ink-soft underline"
        >
          Сбросить фильтры
        </button>
      )}
    </div>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-[12.5px] text-muted">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${FIELD} border-edge-217 px-1.5`}
      >
        {options.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

const priceText = (value: number | null) =>
  value?.toLocaleString("ru-RU") ?? "";

/** Applied on Enter or when left, not at every key. */
function PriceField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const [text, setText] = useState(() => priceText(value));
  // Changed from outside, such as by "Сбросить фильтры" or the browser's "Back".
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(priceText(value));
  }
  const price = parsePrice(text);
  const isWrong = text.trim() !== "" && price === null;

  function commit() {
    if (!isWrong && price !== value) onChange(price);
  }

  return (
    <input
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === "Enter" && commit()}
      placeholder={placeholder}
      aria-label={label}
      aria-invalid={isWrong}
      title="Например: 50 000, 200к или 1,5 млн"
      className={`${FIELD} w-24 px-2 font-jetbrains-mono outline-none placeholder:text-dim-179 ${
        isWrong ? "border-tone-red-55" : "border-edge-217 focus:border-ink"
      }`}
    />
  );
}
