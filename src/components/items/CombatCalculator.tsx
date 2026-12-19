"use client";

import { useState } from "react";
import { Panel } from "@/components/clan/Panel";
import { GearIcon } from "@/components/gear/GearIcon";
import { LevelSelect } from "@/components/gear/LevelSelect";
import { useItemStatsOf } from "@/components/gear/use-item-stats";
import type { AuctionItem } from "@/lib/auction/auction";
import { classLabel } from "@/lib/auction/groups";
import {
  activeConsumables,
  ammoFor,
  describeAmmo,
  effectiveHealth,
  fight,
  fightAtRandom,
  healedBetween,
  healingOf,
  healthOf,
  readAttack,
  readConsumable,
  readNumbers,
  secondsToHeal,
  slowdownOf,
  stoppingReduction,
  sumNumbers,
  ZONES,
  type Accuracy,
  type Attack,
  type Consumable,
  type Numbers,
  type Outcome,
  type Plate,
  type Target,
} from "@/lib/gear/combat";
import { itemStatsPath } from "@/lib/gear/gear";
import { savedContainers, savedSupplies } from "@/lib/gear/saved-builds";
import { AccuracyFields, DEFAULT_ACCURACY } from "./AccuracyFields";
import {
  CHIP,
  Field,
  format,
  formatSeconds,
  REMOVE,
  SURVIVAL,
  type OwnGear,
} from "./combat-parts";
import { fromBuild, NO_CONTAINER } from "./container-build";
import { ContainerComparison } from "./ContainerComparison";
import { ContainerFields } from "./ContainerFields";
import { ItemSearch } from "./ItemSearch";
import { SavedBuilds } from "./SavedBuilds";
import { useContainerTotals } from "./use-container-totals";

/** An item at an upgrade level. */
type Upgraded = { item: AuctionItem; level: number };
const DEFAULT_LEVEL = 15;
const DEFAULT_DISTANCE = 20;
const HEALING_PURPOSE = "Лечение";

const formatSlowdown = (points: number) => {
  const { speed } = slowdownOf(points);
  return speed > 0 ? `−${speed}%` : "нет";
};

const SELECT =
  "h-9 w-full min-w-0 rounded-md border border-solid border-edge-217 bg-surface px-2 text-[13.5px] text-ink outline-none focus:border-ink";
const CELL = "px-3 py-2 text-right font-jetbrains-mono text-[12.5px]";
const HEAD = "px-3 py-2 text-[12px] font-medium text-muted";
const ROW_HEAD = "px-3 py-2 text-left text-[13px] font-normal text-ink-soft";

/** One weapon against one target: how fast it kills, and how the target heals. */
export function CombatCalculator({
  weapons,
  armors,
  bullets,
  plates,
  supplies,
  containers,
  artefacts,
  own,
  startWeapon,
  startArmor,
}: {
  weapons: AuctionItem[];
  armors: AuctionItem[];
  bullets: AuctionItem[];
  plates: AuctionItem[];
  supplies: AuctionItem[];
  containers: AuctionItem[];
  artefacts: AuctionItem[];
  /** The gear of whoever is looking. */
  own: OwnGear[];
  startWeapon: AuctionItem | null;
  startArmor: AuctionItem | null;
}) {
  const upgraded = (item: AuctionItem | null): Upgraded | null =>
    item && { item, level: DEFAULT_LEVEL };
  const [weapon, setWeapon] = useState(upgraded(startWeapon));
  const [ammoId, setAmmoId] = useState<string | null>(null);
  const [wantedDistance, setDistance] = useState(DEFAULT_DISTANCE);
  const [armor, setArmor] = useState(upgraded(startArmor));
  const [plateId, setPlateId] = useState("");
  const [accuracy, setAccuracy] = useState(DEFAULT_ACCURACY);
  const [container, setContainer] = useState(NO_CONTAINER);
  const [taken, setTaken] = useState<AuctionItem[]>([]);

  const [weaponStats] = useUpgradedStats(weapon);
  const [armorStats] = useUpgradedStats(armor);
  const [plateStats] = useStats(plates.filter(({ id }) => id === plateId));
  const takenStats = useStats(taken);
  const [inContainer] = useContainerTotals([{ key: "current", container }]);
  const saved = savedContainers.useList();
  // Launchers have no upgrade levels.
  if (weapon && weapon.level > 0 && weaponStats?.hasFailed) {
    setWeapon({ ...weapon, level: 0 });
  }
  const ammo = weaponStats?.stats ? ammoFor(weaponStats.stats, bullets) : [];
  const ammoStats = useStats(ammo);

  const chosen = ammo.findIndex(({ id }) => id === ammoId);
  // Plain ammunition until something else is chosen.
  const plain = ammoStats.findIndex(
    ({ stats }) => stats && !describeAmmo(stats),
  );
  const ammoIndex = Math.max(0, chosen >= 0 ? chosen : plain);
  const needed = [
    weaponStats,
    armorStats,
    plateStats,
    ...ammoStats,
    ...takenStats,
    inContainer,
  ].filter((one) => one !== undefined);
  const isLoading = needed.some(({ isCurrent }) => !isCurrent);
  const hasFailed = needed.some((one) => one.hasFailed);

  const attack =
    weaponStats?.stats &&
    readAttack(weaponStats.stats, ammoStats[ammoIndex]?.stats ?? null);
  const reach = attack ? Math.floor(attack.curve.max) : 0;
  const distance = Math.min(wantedDistance, reach);

  const consumables = taken.flatMap((item, i) => {
    const stats = takenStats[i]?.stats;
    return stats ? [readConsumable(item, stats)] : [];
  });
  const armorNumbers = armorStats?.stats ? readNumbers(armorStats.stats) : {};
  const plateNumbers = plateStats?.stats ? readNumbers(plateStats.stats) : {};
  const containerTotal = inContainer.numbers;
  const targetWith = (inside: Numbers): Target => ({
    worn: [armorNumbers, inside, plateNumbers],
    consumables,
  });
  const target = targetWith(containerTotal);
  const plate: Plate | null = plateNumbers["Прочность"]
    ? {
        durability: plateNumbers["Прочность"],
        absorption: plateNumbers["Поглощение урона"] ?? 0,
      }
    : null;

  const ownOf = (kind: OwnGear["kind"]) =>
    own.filter((item) => item.kind === kind);

  return (
    <>
      <div className="grid items-start gap-5 min-[900px]:grid-cols-2">
        <Panel title="Стрелок" className="">
          <div className="flex flex-col gap-4 p-4">
            <UpgradedPicker
              label="Оружие"
              items={weapons}
              own={ownOf("weapon")}
              value={weapon}
              onChange={(next) => {
                setWeapon(next);
                // Others may not fit it.
                if (next?.item.id !== weapon?.item.id) setAmmoId(null);
              }}
            />
            {weaponStats?.stats && !attack && (
              <p className="m-0 text-[13px] text-muted">
                У этого оружия нет своего урона: его наносит снаряд. Посчитать
                его нельзя.
              </p>
            )}
            {attack && (
              <>
                <Field label="Патроны">
                  {ammo.length > 0 ? (
                    <select
                      aria-label="Патроны"
                      value={ammo[ammoIndex].id}
                      onChange={(event) => setAmmoId(event.target.value)}
                      className={SELECT}
                    >
                      {ammo.map((item, i) => {
                        const stats = ammoStats[i]?.stats;
                        const effect = stats ? describeAmmo(stats) : "";
                        return (
                          <option key={item.id} value={item.id}>
                            {item.name}
                            {effect && ` · ${effect}`}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <span className="text-[13px] text-muted">
                      Подходящих патронов в базе нет, считаю без них
                    </span>
                  )}
                </Field>
                <Field label={`Дистанция: ${distance} м`}>
                  <input
                    type="range"
                    aria-label="Дистанция"
                    aria-valuetext={`${distance} м`}
                    min={0}
                    max={reach}
                    value={distance}
                    onChange={(event) =>
                      setDistance(Number(event.target.value))
                    }
                    className="w-full accent-ink"
                  />
                </Field>
                <AccuracyFields
                  accuracy={accuracy}
                  hasPlate={plate !== null}
                  onChange={setAccuracy}
                />
              </>
            )}
          </div>
        </Panel>

        <Panel title="Цель" className="">
          <div className="flex flex-col gap-4 p-4">
            <UpgradedPicker
              label="Броня"
              items={armors}
              own={ownOf("armor")}
              value={armor}
              onChange={setArmor}
            />
            <Field label="Бронепластина">
              <select
                aria-label="Бронепластина"
                value={plateId}
                onChange={(event) => setPlateId(event.target.value)}
                className={SELECT}
              >
                <option value="">Без пластины</option>
                {plates
                  .toSorted((a, b) => a.name.localeCompare(b.name, "ru"))
                  .map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </select>
              {plate && (
                <span className="text-[12.5px] text-muted">
                  Прочность {format(plate.durability)}, поглощает{" "}
                  {format(plate.absorption)}% урона в тело
                </span>
              )}
            </Field>
            <ContainerFields
              containers={containers}
              artefacts={artefacts}
              own={own.filter(
                ({ kind }) => kind === "container" || kind === "backpack",
              )}
              value={container}
              stats={inContainer.stats}
              total={containerTotal}
              onChange={setContainer}
            />
            <ConsumablePicker
              supplies={supplies}
              taken={taken}
              consumables={consumables}
              onChange={setTaken}
            />
          </div>
        </Panel>
      </div>

      {hasFailed && (
        <p role="alert" className="m-0 text-[13px] text-tone-red-55">
          Часть характеристик из базы игры сейчас недоступна, поэтому расчёт
          неполный.
        </p>
      )}
      <div
        aria-busy={isLoading}
        className={`flex flex-col gap-5 ${isLoading ? "opacity-50" : ""}`}
      >
        <Panel title="Урон и время убийства" className="">
          {attack ? (
            <FightTable
              attack={attack}
              target={target}
              plate={plate}
              distance={distance}
              accuracy={accuracy}
            />
          ) : (
            <div className="p-6 text-center text-[13px] text-muted">
              {weapon && !weaponStats?.stats
                ? "Загружаю характеристики…"
                : "Выберите оружие, чтобы увидеть DPS и TTK"}
            </div>
          )}
        </Panel>
        <ContainerComparison
          containers={containers}
          artefacts={artefacts}
          saved={saved}
          current={container}
          targetWith={targetWith}
          fight={attack ? { attack, distance, plate, accuracy } : null}
          onOpen={(build) =>
            setContainer(
              fromBuild(build, { containers, artefacts }) ?? NO_CONTAINER,
            )
          }
          onRemove={(name) =>
            savedContainers.save(saved.filter((one) => one.name !== name))
          }
        />
        <div className="grid items-start gap-5 min-[900px]:grid-cols-2">
          <div className="flex flex-col gap-5">
            <HealthPanel
              target={target}
              attack={attack ?? null}
              plate={plate}
            />
            <StoppingPanel
              target={target}
              attack={attack ?? null}
              distance={distance}
            />
          </div>
          <HealingPanel target={target} />
        </div>
        <SourcesPanel
          target={target}
          sources={[
            { label: "Броня", numbers: armorNumbers },
            { label: "Контейнер", numbers: containerTotal },
            { label: "Пластина", numbers: plateNumbers },
          ]}
        />
      </div>
      <Explanation />
    </>
  );
}

const useStats = (items: AuctionItem[]) =>
  useItemStatsOf(
    items.map((item) => ({ id: item.id, path: itemStatsPath(item) })),
  );

const useUpgradedStats = (value: Upgraded | null) =>
  useItemStatsOf(
    value
      ? [
          {
            id: value.item.id,
            path: itemStatsPath(value.item, value.level),
          },
        ]
      : [],
  );

function UpgradedPicker({
  label,
  items,
  own,
  value,
  onChange,
}: {
  label: string;
  items: AuctionItem[];
  own: OwnGear[];
  value: Upgraded | null;
  onChange: (value: Upgraded | null) => void;
}) {
  return (
    <Field label={label}>
      {value ? (
        <div className="flex items-center gap-3">
          <GearIcon item={value.item} size={44} />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] leading-tight font-semibold text-ink">
              {value.item.name}
            </div>
            <div className="mt-0.5 text-[12px] text-muted">
              {classLabel(value.item.category)}
            </div>
          </div>
          <LevelSelect
            name={value.item.name}
            level={value.level}
            onChange={(level) => onChange({ ...value, level })}
          />
          <button
            type="button"
            aria-label={`Убрать: ${value.item.name}`}
            onClick={() => onChange(null)}
            className={REMOVE}
          >
            ×
          </button>
        </div>
      ) : (
        <ItemSearch
          items={items}
          label={`Найти: ${label.toLowerCase()}`}
          emptyText="Такого предмета нет"
          onPick={(item) => onChange({ item, level: DEFAULT_LEVEL })}
        >
          {own.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12.5px] text-muted">Ваше:</span>
              {own.map(({ level, id, category, name, rank }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    onChange({ item: { id, category, name, rank }, level })
                  }
                  className={CHIP}
                >
                  <span className="truncate">{name}</span>
                  <span className="font-jetbrains-mono text-[12px] text-muted">
                    +{level}
                  </span>
                </button>
              ))}
            </div>
          )}
        </ItemSearch>
      )}
    </Field>
  );
}

function ConsumablePicker({
  supplies,
  taken,
  consumables,
  onChange,
}: {
  supplies: AuctionItem[];
  taken: AuctionItem[];
  /** Those of them that have loaded. */
  consumables: Consumable[];
  onChange: (taken: AuctionItem[]) => void;
}) {
  const active = activeConsumables(consumables, 0);
  const saved = savedSupplies.useList();
  return (
    <Field label="Аптечки, еда, стимуляторы: приняты перед боем">
      <SavedBuilds
        label="Наборы"
        saved={saved}
        current={taken.length > 0 ? taken.map(({ id }) => id) : null}
        suggestedName="Набор"
        onOpen={(ids) =>
          onChange(
            ids.flatMap((id) => supplies.find((one) => one.id === id) ?? []),
          )
        }
        onNew={() => onChange([])}
        onSave={savedSupplies.save}
      />
      {taken.length > 0 && (
        <ul className="flex flex-col gap-1">
          {taken.map((item) => {
            const known = consumables.find(({ id }) => id === item.id);
            const isReplaced =
              known && !active.some(({ id }) => id === item.id);
            return (
              <li key={item.id} className="flex items-center gap-2.5">
                <GearIcon item={item} size={28} />
                <div
                  className={`min-w-0 flex-1 text-[13px] leading-tight ${isReplaced ? "text-muted" : "text-ink"}`}
                >
                  {item.name}
                  <div className="text-[12px] text-muted">
                    {known ? describeConsumable(known) : "Загружаю…"}
                    {isReplaced && (
                      <b className="font-semibold">
                        {" "}
                        · не действует: вытеснен другим того же назначения
                      </b>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Убрать: ${item.name}`}
                  onClick={() =>
                    onChange(taken.filter(({ id }) => id !== item.id))
                  }
                  className={REMOVE}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <ItemSearch
        items={supplies.filter(({ id }) => !taken.some((t) => t.id === id))}
        label="Добавить аптечку, еду или стимулятор"
        emptyText="Такого расходника нет"
        onPick={(item) => onChange([...taken, item])}
      />
    </Field>
  );
}

function describeConsumable({ purpose, seconds, numbers }: Consumable) {
  const effects = SURVIVAL.flatMap(({ label, unit }) =>
    numbers[label] ? [`${label} ${format(numbers[label], 2)}${unit}`] : [],
  );
  const lasts =
    seconds >= 60 ? `${format(seconds / 60)} мин` : `${format(seconds)} с`;
  return [
    purpose,
    seconds > 0 && lasts,
    ...(effects.length > 0 ? effects : ["на расчёт не влияет"]),
  ]
    .filter(Boolean)
    .join(" · ");
}

function FightTable({
  attack,
  target,
  plate,
  distance,
  accuracy,
}: {
  attack: Attack;
  target: Target;
  plate: Plate | null;
  distance: number;
  accuracy: Accuracy;
}) {
  const mixed = fightAtRandom(attack, target, { accuracy, distance, plate });
  const rows = ZONES.flatMap(({ id, label }) => {
    const outcome = (withPlate: boolean) =>
      fight(attack, target, {
        zone: id,
        distance,
        plate: withPlate ? plate : null,
      });
    return id === "body" && plate && !attack.ignoresPlates
      ? [
          { label: "Тело, с пластиной", outcome: outcome(true) },
          { label: "Тело, без пластины", outcome: outcome(false) },
        ]
      : [{ label, outcome: outcome(false) }];
  });
  const plateBreaksAt = rows.find(({ outcome }) => outcome?.plateBreaksAt)
    ?.outcome?.plateBreaksAt;
  const hasReloads = rows.some(({ outcome }) => outcome?.kill?.reloads);

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-solid border-line">
              <th scope="col" className={`${HEAD} text-left`}>
                Попадания
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                TTK
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Выстрелов
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Урон
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                DPS
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                DPS с&nbsp;перезарядкой
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Замедление
              </th>
            </tr>
          </thead>
          <tbody>
            {mixed && (
              <tr
                data-zone="По вашим процентам"
                className="border-b border-solid border-line bg-head"
              >
                <th scope="row" className={`${ROW_HEAD} font-semibold`}>
                  По вашим процентам
                </th>
                <td className={`${CELL} font-bold whitespace-nowrap text-ink`}>
                  {mixed.kill
                    ? `≈ ${formatSeconds(mixed.kill.seconds)}`
                    : "не убивает"}
                </td>
                <td className={`${CELL} text-ink`}>
                  {mixed.kill ? `≈ ${format(mixed.kill.shots)}` : "—"}
                </td>
                <td className={`${CELL} text-ink`}>{format(mixed.damage)}</td>
                <td className={`${CELL} text-ink`}>
                  {mixed.dps === null ? "—" : format(mixed.dps)}
                </td>
                <td className={`${CELL} text-ink`}>
                  {format(mixed.dpsWithReloads)}
                </td>
                <td className={`${CELL} text-ink`}>
                  {formatSlowdown(mixed.stopping)}
                </td>
              </tr>
            )}
            {rows.map(({ label, outcome }) => (
              <tr
                key={label}
                data-zone={label}
                className="border-b border-solid border-line-soft last:border-b-0"
              >
                <th scope="row" className={ROW_HEAD}>
                  {label}
                </th>
                {outcome && <OutcomeCells outcome={outcome} />}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 border-t border-solid border-line px-4 py-3 text-[12.5px] leading-[1.45] text-muted">
        {mixed && (
          <>
            «По вашим процентам» — среднее по {format(mixed.fights, 0)} боёв со
            случайными попаданиями и промахами
            {mixed.kill &&
              `; в девяти из десяти цель погибает за ${formatSeconds(mixed.kill.secondsOfMost)}`}
            .{" "}
            {mixed.kill &&
              mixed.killedShare < 99.5 &&
              `Цель погибает только в ${format(mixed.killedShare, 0)}% боёв, среднее посчитано по ним. `}
          </>
        )}
        В остальных строках все выстрелы попадают в одно место. Урон и DPS —
        сколько здоровья теряет эта цель с её защитой; первый выстрел в нулевую
        секунду. Замедление — наибольшее за бой.
        {plate && attack.ignoresPlates && " Это оружие игнорирует пластины."}
        {plateBreaksAt &&
          ` Пластина ломается на ${plateBreaksAt}-м попадании в неё.`}
        {hasReloads && " TTK включает перезарядки."}
      </p>
    </>
  );
}

function OutcomeCells({ outcome }: { outcome: Outcome }) {
  const { damage, dps, dpsWithReloads, kill, stopping } = outcome;
  return (
    <>
      <td className={`${CELL} font-bold whitespace-nowrap text-ink`}>
        {kill ? formatSeconds(kill.seconds) : "не убивает"}
      </td>
      <td className={`${CELL} text-ink`}>{kill ? kill.shots : "—"}</td>
      <td className={`${CELL} text-ink`}>{format(damage)}</td>
      <td className={`${CELL} text-ink`}>{dps === null ? "—" : format(dps)}</td>
      <td className={`${CELL} text-ink`}>{format(dpsWithReloads)}</td>
      <td className={`${CELL} text-ink`}>{formatSlowdown(stopping)}</td>
    </>
  );
}

/** A name and what it is, one under another. */
function Figures({
  rows,
}: {
  rows: { label: string; hint?: string; value: string; isMain?: boolean }[];
}) {
  return (
    <dl className="m-0 flex flex-col">
      {rows.map(({ label, hint, value, isMain }) => (
        <div
          key={label}
          data-figure={label}
          className="flex items-baseline justify-between gap-4 border-b border-solid border-line-soft px-4 py-2 last:border-b-0"
        >
          <dt className="min-w-0 text-[13px] text-ink-soft">
            {label}
            {hint && <div className="text-[12px] text-muted">{hint}</div>}
          </dt>
          <dd
            className={`m-0 flex-none font-jetbrains-mono text-ink ${isMain ? "text-[16px] font-bold" : "text-[13px]"}`}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function HealthPanel({
  target,
  attack,
  plate,
}: {
  target: Target;
  attack: Attack | null;
  plate: Plate | null;
}) {
  const numbers = sumNumbers(target);
  const effective = effectiveHealth(numbers);
  return (
    <Panel title="Приведённое здоровье" className="">
      <Figures
        rows={[
          { label: "Здоровье", value: format(healthOf(numbers)) },
          {
            label: "Приведённое здоровье",
            hint: "Сколько урона пулями выдержит без учёта бронебойности",
            value: format(effective),
            isMain: true,
          },
          ...(attack
            ? [
                {
                  label: "Против выбранных патронов",
                  hint: `Бронебойность ${format(attack.penetration)}%`,
                  value: format(effectiveHealth(numbers, attack.penetration)),
                },
              ]
            : []),
          ...(plate && plate.absorption > 0
            ? [
                {
                  label: "В тело, с пластиной",
                  hint: "Без бронебойности и пробития пластин",
                  value: format(
                    plate.absorption >= 100
                      ? effective + plate.durability
                      : Math.min(
                          effective / (1 - plate.absorption / 100),
                          effective + plate.durability,
                        ),
                  ),
                },
              ]
            : []),
        ]}
      />
    </Panel>
  );
}

function StoppingPanel({
  target,
  attack,
  distance,
}: {
  target: Target;
  attack: Attack | null;
  distance: number;
}) {
  const reduction = stoppingReduction(sumNumbers(target));
  const first =
    attack && fight(attack, target, { zone: "body", distance, plate: null });
  const { speed, stamina } = slowdownOf(first?.firstStopping ?? 0);
  return (
    <Panel title="Стойкость и замедление" className="">
      <Figures
        rows={[
          {
            label: "Гасит останавливающее действие на",
            hint: "Стойкость вместе с защитой от разрыва",
            value: `${format(reduction)}%`,
            isMain: true,
          },
          ...(attack && first
            ? [
                {
                  label: "Останавливающее действие патронов",
                  value: format(attack.stopping),
                },
                {
                  label: "Одно попадание в тело накладывает",
                  hint: "Из 200 возможных, без пластины",
                  value: format(first.firstStopping),
                },
                {
                  label: "Скорость после него",
                  hint: `Восстановление выносливости ${stamina > 0 ? `−${stamina}%` : "без штрафа"}`,
                  value: speed > 0 ? `−${speed}%` : "без штрафа",
                },
              ]
            : []),
        ]}
      />
    </Panel>
  );
}

function HealingPanel({ target }: { target: Target }) {
  const numbers = sumNumbers(target);
  const { periodic, regeneration, regenerationUnderFire } = healingOf(numbers);
  const underFire = periodic + regenerationUnderFire;
  const perSecond = (value: number) => `${format(value, 2)}/с`;
  const active = activeConsumables(target.consumables, 0);
  const medkit = active.find(({ purpose }) => purpose === HEALING_PURPOSE);
  const without: Target = {
    ...target,
    consumables: target.consumables.filter(({ id }) => id !== medkit?.id),
  };
  const gain = (isUnderFire: boolean) =>
    medkit
      ? healedBetween(target, 0, medkit.seconds, isUnderFire) -
        healedBetween(without, 0, medkit.seconds, isUnderFire)
      : 0;
  const instant = active.reduce(
    (sum, { numbers: own }) => sum + (own["Мгновенное лечение"] ?? 0),
    0,
  );
  return (
    <Panel title="Лечение, единиц здоровья" className="">
      <Figures
        rows={[
          {
            label: "Периодическое лечение",
            hint: "Одинаково и под огнём",
            value: perSecond(periodic),
          },
          {
            label: "Регенерация вне боя",
            value: perSecond(regeneration),
          },
          {
            label: "Регенерация под огнём",
            hint: "5 секунд после урона остаётся 20%",
            value: perSecond(regenerationUnderFire),
          },
          {
            label: "Всего под огнём",
            hint: `Перекрывает ${format((underFire * effectiveHealth(numbers)) / healthOf(numbers))} DPS пулями до брони`,
            value: perSecond(underFire),
            isMain: true,
          },
          ...(medkit
            ? [
                {
                  label: `${medkit.name} за ${format(medkit.seconds)} с`,
                  hint: `Вне боя ${format(gain(false))}`,
                  value: `+${format(gain(true))}`,
                },
              ]
            : []),
          ...(instant > 0
            ? [
                {
                  label: "Мгновенное лечение",
                  hint: "В TTK не входит",
                  value: `+${format(instant)}`,
                },
              ]
            : []),
          {
            label: "С 1 здоровья до полного",
            hint: `Под огнём ${formatSeconds(secondsToHeal(target, true))}`,
            value: formatSeconds(secondsToHeal(target, false)),
          },
        ]}
      />
    </Panel>
  );
}

function SourcesPanel({
  target,
  sources,
}: {
  target: Target;
  sources: { label: string; numbers: Numbers }[];
}) {
  const active = activeConsumables(target.consumables, 0);
  const total = sumNumbers(target);
  const columns = [
    ...sources,
    {
      label: "Расходники",
      numbers: sumNumbers({ worn: [], consumables: active }),
    },
    { label: "Итого", numbers: total },
  ];
  return (
    <Panel title="Откуда характеристики цели" className="">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-solid border-line">
              <th className={`${HEAD} text-left`}>
                <span className="sr-only">Характеристика</span>
              </th>
              {columns.map(({ label }) => (
                <th key={label} scope="col" className={`${HEAD} text-right`}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SURVIVAL.map(({ label, unit }) => (
              <tr
                key={label}
                data-stat={label}
                className="border-b border-solid border-line-soft last:border-b-0"
              >
                <th scope="row" className={ROW_HEAD}>
                  {label}
                </th>
                {columns.map((column) => {
                  const value = column.numbers[label];
                  return (
                    <td
                      key={column.label}
                      className={`${CELL} ${value ? "text-ink" : "text-muted"} ${column.label === "Итого" ? "font-bold" : ""}`}
                    >
                      {value ? `${format(value, 2)}${unit}` : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

const SOURCE_LINK = "text-ink";

function Explanation() {
  return (
    <details className="rounded-md border border-solid border-line bg-surface px-4 py-3 text-[13px] leading-normal text-ink-soft">
      <summary className="cursor-pointer font-semibold text-ink">
        Как это считается и чему верить
      </summary>
      <div className="mt-3 flex max-w-[90ch] flex-col gap-3">
        <p className="m-0">
          <b>От разработчиков.</b> Характеристики предметов — из базы игры.
          Базовая регенерация 2,5% здоровья в секунду, после урона она на 5
          секунд падает на 80%. Периодическое лечение идёт каждую секунду и под
          огнём, эффективность лечения меняет его, но не регенерацию. Из
          расходников одного назначения действует один, с большим приоритетом (
          <a
            href="https://vk.ru/@stalcraft_official-harakteristiki-personazha-i-chto-na-nih-vliyaet-aksl-8482720"
            target="_blank"
            rel="noreferrer"
            className={SOURCE_LINK}
          >
            статья
          </a>
          ). Замедление: урон попадания × останавливающее действие / 100, затем
          его гасят стойкость и защита от разрыва, но не пулестойкость (
          <a
            href="https://vk.ru/@stalzone-ostanavlivauschee-deistvie"
            target="_blank"
            rel="noreferrer"
            className={SOURCE_LINK}
          >
            статья
          </a>
          ). Эффективность контейнера усиливает свойства артефактов, кроме
          заражений. Радиацию, температуру, биозаражение и пси-излучение
          артефактов он сначала складывает, а потом гасит внутренней защитой (
          <a
            href="https://vk.ru/@stalcraft_official-izmeneniya-konteinerov-i-artefaktov-kag602157"
            target="_blank"
            rel="noreferrer"
            className={SOURCE_LINK}
          >
            статья
          </a>
          ).
        </p>
        <p className="m-0">
          <b>Вывели игроки.</b> Урон = урон × 100 / (100 + пулестойкость × (1 −
          бронебойность)), здоровье = 100 + живучесть. Бронебойность оружия и
          патронов складывается. Пластина закрывает только тело, забирает свою
          долю урона и теряет столько же прочности (
          <a
            href="https://stalcraftmeta.com/guides/ttk-calculator-guide"
            target="_blank"
            rel="noreferrer"
            className={SOURCE_LINK}
          >
            источник
          </a>
          ). Дополнительные свойства артефактов: у каждого свой набор из трёх,
          случайно только то, какое откроется раньше. Значений в базе игры нет,
          они с вики игроков и растут с качеством и заточкой, как основные (
          <a
            href="https://stalcraftmeta.com/wiki/artefact"
            target="_blank"
            rel="noreferrer"
            className={SOURCE_LINK}
          >
            вики
          </a>
          ). У Рубика выбор из 24 свойств и, по вики, на одно больше.
        </p>
        <p className="m-0">
          <b>Допущения этого расчёта.</b> Пробитие пластин уменьшает поглощаемую
          долю пропорционально. Огненный, чистый и другой урон патронов
          добавляется к урону пули и не задерживается пластиной. Дробь попадает
          вся. «Дистанция +%» у патронов растягивает все дистанции. Замедление
          за секунду спадает на 60% и пропадает через 1,25 секунды без
          попаданий. Вредные свойства артефактов эффективность тоже усиливает:
          разработчики пишут, что может, а игроки — что нет.
        </p>
        <p className="m-0">
          <b>Не учтено.</b> Обвесы и модули, стрельба очередями, кровотечение,
          горение, отравление от стимуляторов и то, как они ослабляют лечение,
          «Реакции» на урон, «Смертельный выстрел».
        </p>
      </div>
    </details>
  );
}
