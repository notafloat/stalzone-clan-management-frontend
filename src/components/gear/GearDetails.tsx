"use client";

import { useState, useTransition } from "react";
import { saveGear } from "@/app/members/gear-actions";
import { Dialog } from "@/components/Dialog";
import { LocalTime } from "@/components/LocalTime";
import { button } from "@/components/ui/styles";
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
        <div className="min-w-0 flex-1 text-body-medium">
          <div className="flex flex-wrap items-center gap-x-2">
            <span
              className="size-1.75 flex-none rounded-full"
              style={{ backgroundColor: rankColor(item.rank) }}
            />
            {rankLabel(item.rank)}
            <span className="text-on-surface-variant">
              {categoryLabel(item)}
            </span>
          </div>
          <div className="truncate text-on-surface-variant">{player.name}</div>
        </div>
        <span className="flex-none font-mono text-title-medium">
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
        <button type="button" onClick={onClose} className={button("text")}>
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
      <div className="text-body-small text-on-surface-variant">
        Подтверждено {date} · {SOURCE_LABELS[item.source]}
        {item.confirmedBy && `, ${item.confirmedBy}`}
      </div>
    );
  }
  const entry = toEntry(item);
  return (
    <div
      data-gear-unconfirmed
      className="flex flex-col gap-2 rounded-md bg-surface-container-highest px-4 py-3 text-body-medium"
    >
      <span>
        <span className="font-medium text-warning">Не подтверждено.</span>{" "}
        Предмет видели в операции {date}, с тех пор его могли продать или
        переделать.
      </span>
      {canEdit && entry && (
        <span className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => save({ set: [entry], removed: [] })}
            className={button("filled", "small")}
          >
            Предмет ещё есть
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => save({ set: [], removed: [item.id] })}
            className={button("text", "small")}
          >
            Уже нет, убрать
          </button>
          {hasFailed && (
            <span role="alert" className="text-error">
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
      <div className="text-body-medium text-on-surface-variant">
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
