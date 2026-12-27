"use client";

import { useState, type FormEvent } from "react";
import { ModalSheet, SheetHeader } from "@/components/ui/ModalSheet";
import { button, TEXT_FIELD } from "@/components/ui/styles";
import { useConfirm } from "@/components/ui/use-confirm";
import { dayKey, formatInZone, SERVER_TIME_ZONE } from "@/lib/dates";
import { MAX_PLAN_NAME_LENGTH } from "@/lib/map3d/field";
import type { SaveInfo } from "@/lib/map3d/saves";

const defaultName = (prefix: string) => {
  const [, month, day] = dayKey(new Date()).split("-");
  return `${prefix} ${day}.${month}`;
};

function SaveForm({
  label,
  initialName,
  action,
  disabled,
  onSave,
}: {
  label: string;
  initialName: string;
  action: string;
  disabled: boolean;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim()) onSave(name.trim());
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-body-small text-on-surface-variant">
        {label}
        <input
          value={name}
          maxLength={MAX_PLAN_NAME_LENGTH}
          onChange={(event) => setName(event.target.value)}
          className={`${TEXT_FIELD} h-10 px-3`}
        />
      </label>
      <button
        type="submit"
        disabled={disabled || !name.trim()}
        className={`${button("filled")} self-start`}
      >
        {action}
      </button>
    </form>
  );
}

function SaveList({
  title,
  empty,
  saves,
  openId,
  canEdit,
  isBusy,
  onOpen,
  onDelete,
}: {
  title: string;
  empty: string;
  saves: SaveInfo[];
  openId?: string;
  canEdit: boolean;
  isBusy: boolean;
  onOpen: (save: SaveInfo) => void;
  onDelete: (save: SaveInfo) => void;
}) {
  const [ask, confirmDialog] = useConfirm();

  async function remove(save: SaveInfo) {
    const text = `Удалить «${save.name}» для всего клана?`;
    if (await ask(text, "Удалить")) onDelete(save);
  }

  return (
    <section className="flex flex-col gap-2">
      {confirmDialog}
      <h3 className="text-title-small">{title}</h3>
      {saves.length === 0 && (
        <p className="text-body-medium text-on-surface-variant">{empty}</p>
      )}
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {saves.map((save) => (
          <li
            key={save.id}
            className={`flex items-center gap-1 rounded-sm py-2 pr-1 pl-3 ${
              save.id === openId
                ? "bg-secondary-container text-on-secondary-container"
                : "bg-surface-container"
            }`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-body-large">{save.name}</p>
              <p className="truncate text-body-small opacity-75">
                {save.updatedBy},{" "}
                {formatInZone(save.updatedAt, "dayMonthTime", SERVER_TIME_ZONE)}
              </p>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onOpen(save)}
              className={button("text", "small")}
            >
              Открыть
            </button>
            {canEdit && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => remove(save)}
                className={`${button("text", "small")} text-error`}
              >
                Удалить
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SavesSheet({
  saves,
  canEdit,
  isBusy,
  hasLayout,
  openPlan,
  hasNewRecording,
  onSavePlan,
  onUpdatePlan,
  onSaveRecording,
  onOpen,
  onDelete,
  onClose,
}: {
  /** Null without a database. */
  saves: SaveInfo[] | null;
  canEdit: boolean;
  isBusy: boolean;
  /** Something stands. */
  hasLayout: boolean;
  openPlan: SaveInfo | null;
  hasNewRecording: boolean;
  onSavePlan: (name: string) => void;
  onUpdatePlan: () => void;
  onSaveRecording: (name: string) => void;
  onOpen: (save: SaveInfo) => void;
  onDelete: (save: SaveInfo) => void;
  onClose: () => void;
}) {
  const common = { canEdit, isBusy, onOpen, onDelete };
  return (
    <ModalSheet label="Планы и записи" onClose={onClose}>
      <SheetHeader onClose={onClose}>
        <h2 className="text-title-large">Планы и записи</h2>
      </SheetHeader>
      {saves ? (
        <div className="flex flex-col gap-7 px-4 pb-6">
          {canEdit && hasNewRecording && (
            <SaveForm
              label="Название записи"
              initialName={defaultName("Манёвр")}
              action="Сохранить запись"
              disabled={isBusy}
              onSave={onSaveRecording}
            />
          )}
          {canEdit && !hasNewRecording && (
            <div className="flex flex-col gap-3">
              {openPlan && hasLayout && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onUpdatePlan}
                  className={`${button("tonal")} max-w-full self-start`}
                >
                  <span className="truncate">Обновить «{openPlan.name}»</span>
                </button>
              )}
              <SaveForm
                key={openPlan?.id}
                label={openPlan ? "Или новый план" : "Название плана"}
                initialName={defaultName("КВ")}
                action="Сохранить план"
                disabled={isBusy || !hasLayout}
                onSave={onSavePlan}
              />
              <p className="text-body-small text-pretty text-on-surface-variant">
                {hasLayout
                  ? "В план войдут все постройки и враги на карте. Его увидит весь клан."
                  : "Сначала поставьте на карту постройки или врагов."}
              </p>
            </div>
          )}
          {!canEdit && (
            <p className="text-body-small text-pretty text-on-surface-variant">
              Открывать планы и записи может весь клан, а сохранять — те, кому
              открыт доступ к картам.
            </p>
          )}
          <SaveList
            title="Планы"
            empty="Планов пока нет."
            saves={saves.filter(({ kind }) => kind === "plan")}
            openId={openPlan?.id}
            {...common}
          />
          <SaveList
            title="Записи"
            empty="Записей пока нет. Кнопка с кружком на карте запишет, кто куда шёл."
            saves={saves.filter(({ kind }) => kind === "recording")}
            {...common}
          />
        </div>
      ) : (
        <p className="px-4 pb-6 text-body-medium text-on-surface-variant">
          Планы и записи сейчас недоступны: нет связи с базой данных.
        </p>
      )}
    </ModalSheet>
  );
}
