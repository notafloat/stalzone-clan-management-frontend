"use client";

import { Fragment } from "react";
import { Panel } from "@/components/clan/Panel";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { button } from "@/components/ui/styles";
import type { AuctionItem } from "@/lib/auction/auction";
import {
  effectiveHealth,
  fightAtRandom,
  healedBetween,
  healthOf,
  stoppingReduction,
  sumNumbers,
  type Accuracy,
  type Attack,
  type Numbers,
  type Plate,
  type Target,
} from "@/lib/gear/combat";
import { placesOf, type Direction } from "@/lib/gear/compare";
import { PROPERTIES, roundTotal } from "@/lib/gear/properties";
import {
  isSameBuild,
  type ContainerBuild,
  type Saved,
} from "@/lib/gear/saved-builds";
import { ArtefactName } from "./ArtefactName";
import { format, formatSeconds } from "./combat-parts";
import { fromBuild, toBuild, type Container } from "./container-build";
import { PLACES } from "./places";
import { useContainerTotals } from "./use-container-totals";

type Column = {
  key: string;
  name: string;
  container: Container;
  /** Null for what isn't saved. */
  saved: ContainerBuild | null;
  isOpen: boolean;
};

type Row = {
  label: string;
  values: { text: string; number: number }[];
  direction: Direction;
};

const makeRow = (
  label: string,
  numbers: number[],
  show: (number: number) => string,
  direction: Direction = "higher",
): Row => ({
  label,
  direction,
  values: numbers.map((number) => ({ number, text: show(number) })),
});

/** The saved containers and the present one, on the same target in the same fight. */
export function ContainerComparison({
  containers,
  artefacts,
  saved,
  current,
  targetWith,
  fight,
  onOpen,
  onRemove,
}: {
  containers: AuctionItem[];
  artefacts: AuctionItem[];
  saved: Saved<ContainerBuild>[];
  current: Container;
  /** The target with other things in its container. */
  targetWith: (container: Numbers) => Target;
  /** Null without a weapon. */
  fight: {
    attack: Attack;
    distance: number;
    plate: Plate | null;
    accuracy: Accuracy;
  } | null;
  onOpen: (build: ContainerBuild) => void;
  onRemove: (name: string) => void;
}) {
  const currentBuild = toBuild(current);
  const columns = saved.flatMap(({ name, build }): Column[] => {
    const container = fromBuild(build, { containers, artefacts });
    if (!container) return [];
    const key = encodeURIComponent(name);
    const isOpen = isSameBuild(build, currentBuild);
    return [{ key, name, container, saved: build, isOpen }];
  });
  if (current.item && !columns.some(({ isOpen }) => isOpen)) {
    columns.unshift({
      key: "present",
      name: `Сейчас: ${current.item.name}`,
      container: current,
      saved: null,
      isOpen: true,
    });
  }
  const totals = useContainerTotals(columns);
  if (saved.length === 0) return null;

  if (columns.length < 2) {
    return (
      <Panel title="Сравнение контейнеров" className="">
        <p className="m-0 px-4 pb-4 text-body-medium text-on-surface-variant">
          Пока есть только один. Нажмите «Новый» над контейнером, соберите
          другой, и они встанут рядом.
        </p>
      </Panel>
    );
  }

  const targets = totals.map(({ numbers }) => targetWith(numbers));
  const sums = targets.map((target) => sumNumbers(target));
  const healing = (isUnderFire: boolean) =>
    targets.map((target) => healedBetween(target, 0, 1, isUnderFire));
  const perSecond = (value: number) => `${format(value, 2)}/с`;

  const outcomes = [
    ...(fight
      ? [
          makeRow(
            "TTK по вашим процентам",
            // Never killed is as good as it gets.
            targets.map(
              (target) =>
                fightAtRandom(fight.attack, target, fight)?.kill?.seconds ??
                Infinity,
            ),
            (value) =>
              Number.isFinite(value)
                ? `≈ ${formatSeconds(value)}`
                : "не убивает",
          ),
        ]
      : []),
    makeRow(
      "Приведённое здоровье",
      sums.map((numbers) => effectiveHealth(numbers)),
      (value) => format(value),
    ),
    makeRow("Здоровье", sums.map(healthOf), (value) => format(value)),
    makeRow("Лечение под огнём", healing(true), perSecond),
    makeRow("Лечение вне боя", healing(false), perSecond),
    makeRow(
      "Гасит останавливающее действие",
      sums.map(stoppingReduction),
      (value) => `${format(value)}%`,
    ),
  ];
  const properties = PROPERTIES.map(({ label, unit = "", better }) =>
    makeRow(
      label,
      totals.map(({ numbers }) => roundTotal(numbers[label] ?? 0)),
      (value) => (value === 0 ? "—" : `${format(value, 2)}${unit}`),
      better,
    ),
  ).filter(({ values }) => values.some(({ number }) => number !== 0));

  return (
    <Panel title="Сравнение контейнеров" className="">
      {/* Relative, or its texts for screen readers would widen the page. */}
      <div className="relative overflow-x-auto">
        <table
          data-containers
          className="w-full border-collapse text-body-medium"
        >
          <thead>
            <tr className="align-top">
              <th className="sticky left-0 z-1 w-55 min-w-28 bg-surface-container-low p-3">
                <span className="sr-only">Характеристика</span>
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className="min-w-40 p-3 text-left font-normal"
                >
                  <ColumnHead
                    column={column}
                    onOpen={onOpen}
                    onRemove={onRemove}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              { title: "Эта цель с ним", rows: outcomes },
              { title: "Что даёт сам контейнер", rows: properties },
            ].map(({ title, rows }) => (
              <Fragment key={title}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={columns.length + 1}
                    className="bg-surface-container px-3 py-2 text-left text-label-medium text-on-surface-variant"
                  >
                    <span className="sticky left-3">{title}</span>
                  </th>
                </tr>
                {rows.map((row) => (
                  <ComparedRow key={row.label} row={row} totals={totals} />
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 border-t border-solid border-outline-variant/50 px-4 py-3 text-body-small text-on-surface-variant">
        Броня, пластина, расходники и стрелок у всех одни — те, что выбраны
        выше. Зелёным отмечено лучшее для цели значение, красным — худшее,
        жёлтым — промежуточные. Сохранённое хранится в этом браузере.
      </p>
    </Panel>
  );
}

function ComparedRow({
  row: { label, values, direction },
  totals,
}: {
  row: Row;
  totals: { isCurrent: boolean; hasFailed: boolean }[];
}) {
  // No more exact than they are shown.
  const places = placesOf(
    values.map(({ number }, i) =>
      totals[i].hasFailed ? null : roundTotal(number),
    ),
    direction,
  );
  return (
    <tr
      data-row={label}
      className="border-b border-solid border-outline-variant/50 last:border-b-0"
    >
      <th
        scope="row"
        className="sticky left-0 z-1 max-w-55 bg-surface-container-low px-3 py-2 text-left font-normal text-on-surface-variant"
      >
        {label}
      </th>
      {values.map(({ text }, i) => {
        const place = places[i];
        return (
          <td
            key={i}
            className={`px-3 py-2 font-mono text-body-small ${place ? PLACES[place].className : "text-on-surface"} ${totals[i].isCurrent ? "" : "opacity-50"}`}
          >
            {totals[i].hasFailed ? "?" : text}
            {place && <span className="sr-only"> ({PLACES[place].label})</span>}
          </td>
        );
      })}
    </tr>
  );
}

function ColumnHead({
  column: { name, container, saved, isOpen },
  onOpen,
  onRemove,
}: {
  column: Column;
  onOpen: (build: ContainerBuild) => void;
  onRemove: (name: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-label-large text-on-surface">{name}</span>
        {saved && (
          <RemoveButton
            label={`Удалить из сохранённых: ${name}`}
            onClick={() => onRemove(name)}
          />
        )}
      </div>
      <ul className="m-0 flex list-none flex-col p-0 text-body-small text-on-surface-variant">
        {container.artefacts.map((artefact) => (
          <li key={artefact.key}>
            <ArtefactName
              artefact={artefact}
              className="text-body-small text-on-surface-variant"
            />{" "}
            +{artefact.level}, {format(artefact.percent, 2)}%
          </li>
        ))}
        {container.artefacts.length === 0 && (
          <li>{container.known ? "Итоги из игры" : "Без артефактов"}</li>
        )}
      </ul>
      {isOpen ? (
        <span className="text-label-medium text-on-surface-variant">
          {saved ? "Сейчас в расчёте" : "Не сохранён"}
        </span>
      ) : (
        saved && (
          <button
            type="button"
            onClick={() => onOpen(saved)}
            className={`${button("tonal", "small")} self-start`}
          >
            Выбрать
          </button>
        )
      )}
    </div>
  );
}
