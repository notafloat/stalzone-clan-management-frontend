"use client";

import { useState, useTransition } from "react";
import { saveGear } from "@/app/members/gear-actions";
import { Dialog, DIALOG_BUTTON, DIALOG_MAIN_BUTTON } from "@/components/Dialog";
import { LocalTime } from "@/components/LocalTime";
import { toEntry, type GearChanges } from "@/lib/gear/entries";
import {
  categoryLabel,
  formatLevel,
  gearStatsPath,
  holdsArtefacts,
  isConfirmed,
  rankColor,
  rankLabel,
  SOURCE_LABELS,
  type PlayerGear,
} from "@/lib/gear/gear";
import {
  formatTotal,
  listTotals,
  totalClassName,
  type Totals,
} from "@/lib/gear/properties";
import { Artefacts } from "./Artefacts";
import { GearIcon } from "./GearIcon";
import {
  ItemCharacteristics,
  Rows,
  Section,
  ValueRow,
} from "./ItemCharacteristics";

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
      <ItemCharacteristics path={gearStatsPath(item)} />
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
        Пока неизвестны: API игры не сообщает точное качество и дополнительные
        свойства артефактов.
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
