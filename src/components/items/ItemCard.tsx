"use client";

import { useState, type ReactNode } from "react";
import { Panel } from "@/components/clan/Panel";
import { DamageChart } from "@/components/gear/DamageChart";
import {
  ItemCharacteristics,
  Section,
} from "@/components/gear/ItemCharacteristics";
import { isArtefact, QUALITIES } from "@/lib/auction/auction";
import {
  bonusLevel,
  bonusValue,
  hasUsualBonuses,
  possibleBonuses,
} from "@/lib/gear/artefact-bonuses";
import {
  gradeOfPercent,
  MAX_PERCENT,
  MIN_PERCENT,
  parsePercent,
  qualityRange,
  rowAtPercent,
  rowAtQuality,
} from "@/lib/gear/artefact-quality";
import { damageCurve } from "@/lib/gear/damage";
import type { StatRow } from "@/lib/gear/item-stats";
import { PROPERTIES, type PropertyId } from "@/lib/gear/properties";
import {
  canUpgrade,
  gearKind,
  itemStatsPath,
  MAX_GEAR_LEVEL,
} from "@/lib/gear/gear";

const LEVELS = Array.from({ length: MAX_GEAR_LEVEL + 1 }, (_, level) => level);

/** An item's card from the game's database, at any grade and upgrade level it can have. */
export function ItemCard({
  item,
  showDescription = false,
}: {
  item: { category: string; id: string };
  showDescription?: boolean;
}) {
  const [level, setLevel] = useState(0);
  const [grade, setGrade] = useState(0);
  /** An exact percentage as typed. It decides the grade then. */
  const [percentText, setPercentText] = useState("");
  const percent = parsePercent(percentText);
  const isPercentWrong = percentText.trim() !== "" && percent === null;
  const quality = percent === null ? grade : gradeOfPercent(percent);
  const hasQuality = isArtefact(item);
  const kind = gearKind(item.category);
  const hasLevels = hasQuality || (kind !== null && canUpgrade(kind));

  const changeRow = (row: StatRow) =>
    percent === null ? rowAtQuality(row, quality) : rowAtPercent(row, percent);

  function pickGrade(next: number) {
    setGrade(next);
    setPercentText("");
  }

  return (
    <Panel title="Характеристики" className="">
      <div className="flex flex-col gap-3 px-4 py-3.5">
        {hasLevels && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {hasQuality && (
              <>
                <Select label="Качество" value={quality} onChange={pickGrade}>
                  {QUALITIES.map(({ quality, label }) => {
                    const { from, to } = qualityRange(quality);
                    return (
                      <option key={quality} value={quality}>
                        {label} · {from}–{to}%
                      </option>
                    );
                  })}
                </Select>
                <label className="flex items-center gap-2 text-[12.5px] text-muted">
                  Точно, %
                  <input
                    value={percentText}
                    onChange={(event) => setPercentText(event.target.value)}
                    inputMode="decimal"
                    placeholder={`${MIN_PERCENT}–${MAX_PERCENT}`}
                    aria-invalid={isPercentWrong}
                    className={`h-8 w-20 rounded-[5px] border border-solid bg-surface px-2 font-jetbrains-mono text-[13px] text-ink outline-none placeholder:text-dim-179 ${
                      isPercentWrong
                        ? "border-tone-red-55"
                        : "border-edge-217 focus:border-ink"
                    }`}
                  />
                </label>
              </>
            )}
            <Select label="Заточка" value={level} onChange={setLevel}>
              {LEVELS.map((value) => (
                <option key={value} value={value}>
                  +{value}
                </option>
              ))}
            </Select>
            {isPercentWrong && (
              <span role="alert" className="text-[12.5px] text-tone-red-55">
                Качество бывает от {MIN_PERCENT} до {MAX_PERCENT}%
              </span>
            )}
          </div>
        )}
        <ItemCharacteristics
          path={itemStatsPath(item, level)}
          mainTitle=""
          showDescription={showDescription}
          changeRow={hasQuality ? changeRow : undefined}
          renderExtra={(stats) => {
            const curve = damageCurve(stats);
            return (
              curve && (
                <Section title="Урон на дистанции">
                  <DamageChart weapons={[{ id: item.id, curve }]} />
                </Section>
              )
            );
          }}
        />
        {hasQuality && (
          <ArtefactBonuses
            itemId={item.id}
            level={level}
            range={
              percent === null
                ? qualityRange(quality)
                : { from: percent, to: percent }
            }
          />
        )}
        {hasQuality && (
          <p className="m-0 text-[12.5px] leading-[1.45] text-muted">
            {percent === null
              ? "Здесь — от и до. Чтобы увидеть точные значения, введите процент качества артефакта."
              : "Значения для указанного качества. Вредные свойства со знаком ≈ примерные."}
            {quality > 0 &&
              " В базе игры есть только белое качество, остальные посчитаны по формуле, которую вывели игроки."}
          </p>
        )}
      </div>
    </Panel>
  );
}

/** What an artefact can get at +5, +10 and +15. */
function ArtefactBonuses({
  itemId,
  level,
  range: { from, to },
}: {
  itemId: string;
  level: number;
  range: { from: number; to: number };
}) {
  const possible = possibleBonuses(itemId);
  if (possible.length === 0) return null;
  // Before the first of them there is nothing to show the values of.
  const shown = Math.max(level, bonusLevel(itemId, 0));
  const valuesOf = (id: PropertyId, unit = "") =>
    [...new Set([from, to])]
      .map((percent) => bonusValue(itemId, id, { level: shown, percent }))
      .map(
        (value) =>
          value.toLocaleString("ru-RU", {
            maximumFractionDigits: 2,
            signDisplay: "exceptZero",
          }) + unit,
      )
      .join(" … ");
  return (
    <Section title={`Дополнительные свойства, значения на +${shown}`}>
      <dl className="m-0 flex flex-col">
        {PROPERTIES.filter(({ id }) => possible.includes(id)).map(
          ({ id, label, unit }) => (
            <div
              key={id}
              className="flex items-baseline justify-between gap-3 border-b border-solid border-line-soft py-1.5 text-[13px] last:border-b-0"
            >
              <dt className="text-ink-soft">{label}</dt>
              <dd className="m-0 text-right font-jetbrains-mono text-tone-green-52">
                {valuesOf(id, unit)}
              </dd>
            </div>
          ),
        )}
      </dl>
      <p className="mt-2 mb-0 text-[12.5px] leading-[1.45] text-muted">
        {hasUsualBonuses(itemId)
          ? "На +5, +10 и +15 открывается по одному, в случайном порядке: на +15 есть все три."
          : "На +5, +10 и +15 открываются случайные из этого списка."}{" "}
        Значения — с{" "}
        <a
          href="https://stalcraftmeta.com/wiki/artefact"
          target="_blank"
          rel="noreferrer"
          className="text-ink"
        >
          вики игроков
        </a>
        , в базе игры их нет.
      </p>
    </Section>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex items-center gap-2 text-[12.5px] text-muted">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-8 rounded-[5px] border border-solid border-edge-217 bg-surface px-1.5 text-[13px] text-ink"
      >
        {children}
      </select>
    </label>
  );
}
