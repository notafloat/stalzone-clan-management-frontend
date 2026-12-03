"use client";

import { useState, useTransition, type ReactNode } from "react";
import { saveGear } from "@/app/members/gear-actions";
import { Dialog, DIALOG_BUTTON, DIALOG_MAIN_BUTTON } from "@/components/Dialog";
import { toEntry, type DraftGear, type GearChanges } from "@/lib/gear/entries";
import {
  canUpgrade,
  categoryLabel,
  GEAR_KINDS,
  holdsArtefacts,
  isConfirmed,
  shortGearName,
  type GearItem,
  type PlayerGear,
} from "@/lib/gear/gear";
import { NO_CONTENTS } from "@/lib/gear/contents";
import { ArtefactFields } from "./ArtefactFields";
import { GearIcon } from "./GearIcon";
import { GearItemPicker } from "./GearItemPicker";
import { LevelSelect } from "./LevelSelect";
import { PropertyFields } from "./PropertyFields";

/** `isSure` if somebody has confirmed the item, or does so now. */
type DraftItem = GearItem & DraftGear & { isSure: boolean };

const toDraft = (item: PlayerGear): DraftItem => ({
  ...item,
  isSure: isConfirmed(item),
});

const fingerprint = (item: DraftItem) =>
  JSON.stringify([toEntry(item), item.isSure]);

/** Only the differences, so that whatever else is added meanwhile stays as it is. */
function changesBetween(before: PlayerGear[], draft: DraftItem[]): GearChanges {
  const known = new Map(
    before.map((item) => [item.id, fingerprint(toDraft(item))]),
  );
  const kept = new Set(draft.map(({ id }) => id));
  return {
    set: draft.flatMap((item) => {
      const entry = toEntry(item);
      return entry && fingerprint(item) !== known.get(item.id) ? [entry] : [];
    }),
    removed: before.filter(({ id }) => !kept.has(id)).map(({ id }) => id),
  };
}

const LINK_BUTTON =
  "cursor-pointer border-0 bg-transparent p-0 text-[12.5px] text-ink underline disabled:opacity-50";

/** Whether the artefacts were changed, but not yet what they add up to. */
function hasOldTotals(item: DraftItem, before: PlayerGear[]) {
  const known = before.find(({ id }) => id === item.id);
  return (
    known !== undefined &&
    known.artefacts !== item.artefacts &&
    known.totals === item.totals &&
    Object.keys(item.totals).length > 0
  );
}

function Contents({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="mt-1">
      <summary className="w-fit cursor-pointer text-[12.5px] text-muted hover:text-ink">
        {label}
      </summary>
      <div className="py-1.5">{children}</div>
    </details>
  );
}

export function GearEditor({
  player,
  gear,
  onClose,
}: {
  player: { uuid: string; name: string };
  gear: PlayerGear[];
  onClose: () => void;
}) {
  // The gear as it was when the dialog opened: that is what the draft is compared with.
  const [before] = useState(gear);
  const [draft, setDraft] = useState(() => gear.map(toDraft));
  const [hasFailed, setHasFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const changes = changesBetween(before, draft);
  const changeCount = changes.set.length + changes.removed.length;
  const isComplete = draft.every((item) => toEntry(item) !== null);
  const isNew = ({ id }: GearItem) => !before.some((item) => item.id === id);
  const unsureCount = draft.filter(({ isSure }) => !isSure).length;
  const groups = [
    { id: "new", label: "Новое", items: draft.filter(isNew) },
    ...GEAR_KINDS.map(({ id, label }) => ({
      id,
      label,
      items: draft.filter((item) => item.kind === id && !isNew(item)),
    })),
  ].filter(({ items }) => items.length > 0);

  function add(item: GearItem) {
    if (draft.some(({ id }) => id === item.id)) return;
    const known = before.find(({ id }) => id === item.id);
    const level = canUpgrade(item.kind) ? null : 0;
    const added = known ?? { ...item, level, ...NO_CONTENTS };
    setDraft([{ ...added, isSure: true }, ...draft]);
  }

  /** Whoever changes an item knows that the player has it. */
  const change = (id: string, patch: Partial<DraftItem>) =>
    setDraft(
      draft.map((item) =>
        item.id === id ? { ...item, ...patch, isSure: true } : item,
      ),
    );

  function save() {
    startSaving(async () => {
      const ok = await saveGear(player.uuid, changes).catch(() => false);
      setHasFailed(!ok);
      if (ok) onClose();
    });
  }

  return (
    <Dialog
      title={`Снаряжение: ${player.name}`}
      keepOpen={isSaving || changeCount > 0 || !isComplete}
      onClose={onClose}
    >
      <GearItemPicker
        label="Добавить предмет"
        placeholder="Добавить: название, скин или класс"
        onPick={add}
      />

      {unsureCount > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-solid border-line bg-head px-3 py-2 text-[13px]">
          <span className="min-w-0 flex-1">
            <span className="font-semibold text-tone-amber-52">
              Не подтверждено: {unsureCount}.
            </span>{" "}
            Уберите то, чего уже нет.
          </span>
          <button
            type="button"
            disabled={isSaving}
            onClick={() =>
              setDraft(draft.map((item) => ({ ...item, isSure: true })))
            }
            className={LINK_BUTTON}
          >
            Подтвердить все
          </button>
        </div>
      )}

      <div className="flex min-h-20 flex-col gap-3 overflow-auto">
        {groups.map(({ id, label, items }) => (
          <div key={id} data-gear-group={id}>
            <div className="mb-1 text-[12.5px] text-muted">{label}</div>
            {items.map((item) => (
              <div
                key={item.id}
                data-gear-item={item.id}
                className="border-t border-solid border-line-soft py-1.5"
              >
                <div className="flex items-center gap-2.5">
                  <GearIcon item={item} />
                  <div title={item.name} className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {shortGearName(item)}
                    </div>
                    {item.isSure ? (
                      <div className="truncate text-[12px] text-muted">
                        {categoryLabel(item)}
                      </div>
                    ) : (
                      <div className="truncate text-[12px] text-tone-amber-52">
                        не подтверждено ·{" "}
                        <button
                          type="button"
                          disabled={isSaving}
                          aria-label={`Подтвердить: ${item.name}`}
                          onClick={() => change(item.id, {})}
                          className={LINK_BUTTON}
                        >
                          Подтвердить
                        </button>
                      </div>
                    )}
                  </div>
                  {canUpgrade(item.kind) && (
                    <LevelSelect
                      name={item.name}
                      level={item.level}
                      disabled={isSaving}
                      onChange={(level) => change(item.id, { level })}
                    />
                  )}
                  <button
                    type="button"
                    disabled={isSaving}
                    aria-label={`Убрать: ${item.name}`}
                    title="Убрать"
                    onClick={() =>
                      setDraft(draft.filter((other) => other.id !== item.id))
                    }
                    className="size-8 flex-none cursor-pointer rounded-md border-0 bg-transparent text-[15px] text-muted hover:bg-hover hover:text-ink disabled:opacity-50"
                  >
                    ✕
                  </button>
                </div>
                {holdsArtefacts(item.kind) && (
                  <>
                    <Contents label={`Артефакты: ${item.artefacts.length}`}>
                      <ArtefactFields
                        container={item.name}
                        artefacts={item.artefacts}
                        disabled={isSaving}
                        onChange={(artefacts) => change(item.id, { artefacts })}
                      />
                    </Contents>
                    <Contents
                      label={`Итоговые характеристики: ${Object.keys(item.totals).length}`}
                    >
                      <PropertyFields
                        container={item.name}
                        totals={item.totals}
                        disabled={isSaving}
                        onChange={(totals) => change(item.id, { totals })}
                      />
                    </Contents>
                    {hasOldTotals(item, before) && (
                      <div className="text-[12.5px] text-tone-amber-52">
                        Артефакты изменились: поправьте и характеристики или
                        добавьте новый скриншот
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        ))}
        {groups.length === 0 && (
          <div className="py-4 text-center text-[13.5px] text-muted">
            Пока пусто. Найдите предмет в поле выше.
          </div>
        )}
      </div>

      {hasFailed && (
        <div role="alert" className="text-[13px] text-tone-red-55">
          Не удалось сохранить. Обновите страницу и попробуйте ещё раз
        </div>
      )}
      <div className="flex items-center justify-end gap-2 pt-1">
        {!isComplete && (
          <span className="mr-auto text-[12.5px] text-tone-amber-52">
            Выберите уровень улучшения
          </span>
        )}
        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          className={DIALOG_BUTTON}
        >
          Отмена
        </button>
        <button
          type="button"
          disabled={isSaving || changeCount === 0 || !isComplete}
          onClick={save}
          className={DIALOG_MAIN_BUTTON}
        >
          {isSaving ? "Сохраняю…" : "Сохранить"}
        </button>
      </div>
    </Dialog>
  );
}
