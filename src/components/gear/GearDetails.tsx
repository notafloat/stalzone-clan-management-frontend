"use client";

import { useState, useTransition, type ReactNode } from "react";
import { saveGear } from "@/app/members/gear-actions";
import { Dialog, DIALOG_BUTTON, DIALOG_MAIN_BUTTON } from "@/components/Dialog";
import { LocalTime } from "@/components/LocalTime";
import { toEntry, type GearChanges } from "@/lib/gear/entries";
import {
  categoryLabel,
  formatLevel,
  holdsArtefacts,
  isConfirmed,
  rankColor,
  rankLabel,
  SOURCE_LABELS,
  type PlayerGear,
} from "@/lib/gear/gear";
import type { StatRow, StatSection, StatTone } from "@/lib/gear/item-stats";
import {
  formatTotal,
  listTotals,
  totalClassName,
  type Totals,
} from "@/lib/gear/properties";
import { Artefacts } from "./Artefacts";
import { GearIcon } from "./GearIcon";
import { useItemStats } from "./use-item-stats";

/** Full class strings, so Tailwind can detect them. */
const TONE_CLASSES: Record<StatTone, string> = {
  good: "text-tone-green-52",
  bad: "text-tone-red-55",
  upgrade: "text-tone-amber-52",
};

/** Everything there is to know about one item of a player. */
export function GearDetails({
  player,
  item,
  canEdit,
  onClose,
}: {
  player: { uuid: string; name: string };
  item: PlayerGear;
  canEdit: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog title={item.name} keepOpen={false} onClose={onClose}>
      <div className="flex items-center gap-3">
        <GearIcon item={item} />
        <div className="min-w-0 flex-1 text-[13.5px] leading-[1.45]">
          <div className="flex flex-wrap items-center gap-x-2">
            <span
              className="size-1.75 flex-none rounded-full"
              style={{ backgroundColor: rankColor(item.rank) }}
            />
            {rankLabel(item.rank)}
            <span className="text-muted">{categoryLabel(item)}</span>
          </div>
          <div className="truncate text-muted">{player.name}</div>
        </div>
        <span className="flex-none font-jetbrains-mono text-lg font-semibold">
          {formatLevel(item.kind, item.level)}
        </span>
      </div>

      <Confirmation
        player={player}
        item={item}
        canEdit={canEdit}
        onClose={onClose}
      />
      {holdsArtefacts(item.kind) && (
        <>
          {item.artefacts.length > 0 && (
            <Section title="Артефакты">
              <Artefacts artefacts={item.artefacts} />
            </Section>
          )}
          <Section title="Итоговые характеристики">
            <TotalsList totals={item.totals} canEdit={canEdit} />
          </Section>
        </>
      )}
      <Characteristics item={item} />
      <div className="flex justify-end pt-1">
        <button type="button" onClick={onClose} className={DIALOG_BUTTON}>
          Закрыть
        </button>
      </div>
    </Dialog>
  );
}

/** Whether somebody made sure that the player still has it, and the buttons to do so. */
function Confirmation({
  player,
  item,
  canEdit,
  onClose,
}: {
  player: { uuid: string };
  item: PlayerGear;
  canEdit: boolean;
  onClose: () => void;
}) {
  const [hasFailed, setHasFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const date = <LocalTime value={item.confirmedAt} format="date" />;

  function save(changes: GearChanges) {
    startSaving(async () => {
      const ok = await saveGear(player.uuid, changes).catch(() => false);
      setHasFailed(!ok);
      if (ok) onClose();
    });
  }

  if (isConfirmed(item)) {
    return (
      <div className="text-[12.5px] text-muted">
        Подтверждено {date} · {SOURCE_LABELS[item.source]}
        {item.confirmedBy && `, ${item.confirmedBy}`}
      </div>
    );
  }
  const entry = toEntry(item);
  return (
    <div
      data-gear-unconfirmed
      className="flex flex-col gap-2 rounded-md border border-solid border-line bg-head px-3 py-2.5 text-[13px] leading-[1.45]"
    >
      <span>
        <span className="font-semibold text-tone-amber-52">
          Не подтверждено.
        </span>{" "}
        Предмет видели в операции {date}, с тех пор его могли продать или
        переделать.
      </span>
      {canEdit && entry && (
        <span className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => save({ set: [entry], removed: [] })}
            className={DIALOG_MAIN_BUTTON}
          >
            Предмет ещё есть
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => save({ set: [], removed: [item.id] })}
            className={DIALOG_BUTTON}
          >
            Уже нет, убрать
          </button>
          {hasFailed && (
            <span role="alert" className="text-tone-red-55">
              Не удалось сохранить
            </span>
          )}
        </span>
      )}
    </div>
  );
}

function TotalsList({ totals, canEdit }: { totals: Totals; canEdit: boolean }) {
  const rows = listTotals(totals);
  if (rows.length === 0) {
    return (
      <div className="text-[13px] leading-[1.45] text-muted">
        Пока неизвестны: у каждого артефакта случайные свойства, посчитать их
        нельзя.
        {canEdit &&
          " Добавьте скриншот карточки контейнера, и сайт прочитает их с него."}
      </div>
    );
  }
  return (
    <Rows>
      {rows.map(({ id, label, value, unit, better }) => (
        <ValueRow
          key={id}
          label={label}
          value={formatTotal(value, unit)}
          className={totalClassName(value, better)}
        />
      ))}
    </Rows>
  );
}

/** From the game's item database, so the same for everyone who has the item at this level. */
function Characteristics({ item }: { item: PlayerGear }) {
  const { stats, hasFailed } = useItemStats(item);
  if (!stats) {
    return (
      <div role="status" className="text-[13px] text-muted">
        {hasFailed
          ? "Характеристики из базы игры сейчас недоступны"
          : "Загружаю характеристики…"}
      </div>
    );
  }
  return (
    <>
      {stats.sections.map((section, index) => (
        <StatRows
          key={index}
          section={section}
          fallbackTitle={index === 0 ? "Характеристики" : "Прочее"}
        />
      ))}
      {stats.details.length > 0 && (
        <details>
          <summary className="w-fit cursor-pointer text-[13px] text-muted hover:text-ink">
            Показать все свойства
          </summary>
          <div className="flex flex-col gap-3 pt-3">
            {stats.details.map((section, index) => (
              <StatRows key={index} section={section} fallbackTitle="Прочее" />
            ))}
          </div>
        </details>
      )}
    </>
  );
}

function StatRows({
  section: { title, rows },
  fallbackTitle,
}: {
  section: StatSection;
  fallbackTitle: string;
}) {
  return (
    <Section title={title || fallbackTitle}>
      <Rows>
        {rows.map((row, index) => (
          <StatLine key={index} row={row} />
        ))}
      </Rows>
    </Section>
  );
}

function StatLine({ row: { label, value, tone } }: { row: StatRow }) {
  return value ? (
    <ValueRow
      label={label}
      value={value}
      className={tone ? TONE_CLASSES[tone] : ""}
    />
  ) : (
    <div className="col-span-full py-0.75 text-ink-soft">{label}</div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section data-gear-section={title}>
      <h3 className="m-0 mb-1 text-[13px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-8 text-[13px] min-[560px]:grid-cols-2">
      {children}
    </div>
  );
}

function ValueRow({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className: string;
}) {
  return (
    <div
      data-stat={label}
      className="flex items-baseline gap-3 border-b border-solid border-line-soft py-0.75"
    >
      <span className="min-w-0 flex-1 text-ink-soft">{label}</span>
      <span
        className={`flex-none font-jetbrains-mono text-[12.5px] ${className}`}
      >
        {value}
      </span>
    </div>
  );
}
