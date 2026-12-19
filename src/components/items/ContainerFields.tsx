"use client";

import { GearIcon } from "@/components/gear/GearIcon";
import { LevelSelect } from "@/components/gear/LevelSelect";
import { NumberInput } from "@/components/gear/NumberInput";
import type { AuctionItem } from "@/lib/auction/auction";
import {
  bonusLevel,
  bonusValue,
  possibleBonuses,
} from "@/lib/gear/artefact-bonuses";
import {
  gradeOfPercent,
  MAX_PERCENT,
  MIN_PERCENT,
} from "@/lib/gear/artefact-quality";
import type { Numbers } from "@/lib/gear/combat";
import {
  capacityOf,
  effectivenessOf,
  numbersToTotals,
} from "@/lib/gear/container";
import { ARTEFACT_GRADES, gradeColor, MAX_ARTEFACTS } from "@/lib/gear/gear";
import type { ItemStats } from "@/lib/gear/item-stats";
import { savedContainers } from "@/lib/gear/saved-builds";
import {
  listTotals,
  PROPERTIES,
  totalClassName,
  type PropertyId,
} from "@/lib/gear/properties";
import { ArtefactName } from "./ArtefactName";
import {
  CHIP,
  Field,
  format,
  REMOVE,
  signed,
  type OwnGear,
} from "./combat-parts";
import {
  activeBonuses,
  containerFromOwn,
  fromBuild,
  insertArtefact,
  NO_CONTAINER,
  toBuild,
  type Container,
  type InsertedArtefact,
} from "./container-build";
import { ItemSearch } from "./ItemSearch";
import { SavedBuilds } from "./SavedBuilds";

/** A container or backpack with its artefacts. */
export function ContainerFields({
  containers,
  artefacts,
  own,
  value,
  stats,
  total,
  onChange,
}: {
  containers: AuctionItem[];
  artefacts: AuctionItem[];
  own: OwnGear[];
  value: Container;
  /** The container's own card. Null until it loads. */
  stats: ItemStats | null;
  /** What it all adds up to. */
  total: Numbers;
  onChange: (value: Container) => void;
}) {
  const { item, known } = value;
  const saved = savedContainers.useList();
  const listed = listTotals(numbersToTotals(total));
  const capacity = stats ? capacityOf(stats) : MAX_ARTEFACTS;
  const change = (key: string, patch: Partial<InsertedArtefact>) =>
    onChange({
      ...value,
      artefacts: value.artefacts.map((artefact) =>
        artefact.key === key ? { ...artefact, ...patch } : artefact,
      ),
    });

  return (
    <Field label="Контейнер или рюкзак">
      <SavedBuilds
        label="Сохранённые"
        saved={saved}
        current={toBuild(value)}
        suggestedName={item?.name ?? ""}
        onOpen={(build) =>
          onChange(fromBuild(build, { containers, artefacts }) ?? NO_CONTAINER)
        }
        onNew={() => onChange(NO_CONTAINER)}
        onSave={savedContainers.save}
      />
      {item ? (
        <>
          <div className="flex items-center gap-3">
            <GearIcon item={item} size={44} />
            <div className="min-w-0 flex-1">
              <div className="text-[14px] leading-tight font-semibold text-ink">
                {item.name}
              </div>
              <div className="mt-0.5 text-[12px] text-muted">
                {stats
                  ? `Эффективность ${format(effectivenessOf(stats))}% · артефактов ${value.artefacts.length} из ${capacity}`
                  : "Загружаю…"}
              </div>
            </div>
            <button
              type="button"
              aria-label={`Убрать: ${item.name}`}
              onClick={() => onChange(NO_CONTAINER)}
              className={REMOVE}
            >
              ×
            </button>
          </div>
          {value.artefacts.length > 0 && (
            <ul className="flex flex-col gap-1">
              {value.artefacts.map((artefact) => (
                <ArtefactRow
                  key={artefact.key}
                  artefact={artefact}
                  onChange={(patch) => change(artefact.key, patch)}
                  onRemove={() =>
                    onChange({
                      ...value,
                      artefacts: value.artefacts.filter(
                        ({ key }) => key !== artefact.key,
                      ),
                    })
                  }
                />
              ))}
            </ul>
          )}
          {known ? (
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              Характеристики взяты из вашего снаряжения
              <button
                type="button"
                onClick={() => onChange({ ...value, known: null })}
                className={CHIP}
              >
                Собрать из артефактов
              </button>
            </div>
          ) : (
            value.artefacts.length < capacity && (
              <ItemSearch
                items={artefacts}
                label="Добавить артефакт"
                emptyText="Такого артефакта нет"
                onPick={(artefact) =>
                  onChange({
                    ...value,
                    artefacts: [...value.artefacts, insertArtefact(artefact)],
                  })
                }
              />
            )
          )}
          {value.artefacts.length > 0 && (
            <span className="text-[12.5px] leading-[1.45] text-muted">
              Укажите качество каждого артефакта: от него зависят все свойства.
              Дополнительные за +5, +10 и +15 выбираются в списках; если
              получены уже все, выбирать нечего.
            </span>
          )}
        </>
      ) : (
        <ItemSearch
          items={containers}
          label="Найти: контейнер или рюкзак"
          emptyText="Такого контейнера нет"
          onPick={(picked) => onChange({ ...NO_CONTAINER, item: picked })}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {own.length > 0 && (
              <span className="text-[12.5px] text-muted">Ваше:</span>
            )}
            {own.map((one) => (
              <button
                key={one.id}
                type="button"
                onClick={() => onChange(containerFromOwn(one, artefacts))}
                className={CHIP}
              >
                <span className="truncate">{one.name}</span>
              </button>
            ))}
          </div>
        </ItemSearch>
      )}
      {item && listed.length > 0 && (
        <div data-container-total className="mt-1">
          <div className="mb-1 text-[12.5px] text-muted">
            Итоговые характеристики контейнера
          </div>
          <dl className="m-0 grid gap-x-5 gap-y-1 min-[480px]:grid-cols-2">
            {listed.map(({ id, label, value, unit, better }) => (
              <div key={id} className="flex items-baseline gap-1.5">
                <dt className="min-w-0 flex-1 text-[13px] leading-tight text-ink-soft">
                  {label}
                </dt>
                <dd
                  className={`m-0 font-jetbrains-mono text-[13px] ${totalClassName(value, better)}`}
                >
                  {signed(value)}
                  {unit}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Field>
  );
}

function ArtefactRow({
  artefact,
  onChange,
  onRemove,
}: {
  artefact: InsertedArtefact;
  onChange: (patch: Partial<InsertedArtefact>) => void;
  onRemove: () => void;
}) {
  const { item, level, percent, bonuses } = artefact;
  const grade = ARTEFACT_GRADES[gradeOfPercent(percent)];
  /** One already in another place changes places with it. */
  const pick = (index: number, id: PropertyId) => {
    const next = [...bonuses];
    next[bonuses.indexOf(id)] = bonuses[index];
    next[index] = id;
    onChange({ bonuses: next });
  };
  const describe = (id: PropertyId) => {
    const property = PROPERTIES.find((one) => one.id === id);
    const value = bonusValue(item.id, id, { level, percent });
    return `${property?.label} ${signed(value)}${property?.unit ?? ""}`;
  };
  const active = activeBonuses(artefact);
  return (
    <li
      data-artefact={item.id}
      className="flex flex-col gap-1.5 border-b border-solid border-line-soft py-2 last:border-b-0"
    >
      <div className="flex items-center gap-2">
        <span
          title={grade.label}
          className="size-2.5 flex-none rounded-full"
          style={{ backgroundColor: gradeColor(grade.id) }}
        />
        <span className="min-w-0 flex-1 leading-tight">
          <ArtefactName artefact={artefact} className="text-[13px] text-ink" />
        </span>
        <NumberInput
          label={`Качество: ${item.name}`}
          text={`${format(percent, 2)}%`}
          max={MAX_PERCENT}
          onChange={(next) =>
            next !== null && onChange({ percent: Math.max(MIN_PERCENT, next) })
          }
          className="w-18 text-ink"
        />
        <LevelSelect
          name={item.name}
          level={level}
          onChange={(next) => onChange({ level: next })}
        />
        <button
          type="button"
          aria-label={`Убрать: ${item.name}`}
          onClick={onRemove}
          className={REMOVE}
        >
          ×
        </button>
      </div>
      {active.length === bonuses.length
        ? active.length > 0 && (
            <div className="pl-4.5 text-[12.5px] leading-[1.45] text-muted">
              Дополнительно: {active.map(describe).join(" · ")}
            </div>
          )
        : active.map((id, index) => (
            <label
              key={index}
              className="flex items-center gap-2 pl-4.5 text-[12.5px] text-muted"
            >
              <span className="w-8 flex-none font-jetbrains-mono">
                +{bonusLevel(item.id, index)}
              </span>
              <select
                value={id}
                aria-label={`Дополнительное свойство ${index + 1}: ${item.name}`}
                onChange={(event) =>
                  pick(index, event.target.value as PropertyId)
                }
                className="h-8 min-w-0 flex-1 rounded-md border border-solid border-edge-217 bg-surface px-1.5 text-[13px] text-ink outline-none focus:border-ink"
              >
                {possibleBonuses(item.id).map((possible) => (
                  <option key={possible} value={possible}>
                    {describe(possible)}
                  </option>
                ))}
              </select>
            </label>
          ))}
    </li>
  );
}
