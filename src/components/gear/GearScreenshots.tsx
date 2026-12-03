"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { saveScreenshotGear } from "@/app/members/gear-actions";
import { Dialog, DIALOG_BUTTON, DIALOG_MAIN_BUTTON } from "@/components/Dialog";
import { ScreenshotPicker } from "@/components/ScreenshotPicker";
import { mergeContents, NO_CONTENTS } from "@/lib/gear/contents";
import { toEntry, type ScreenshotGear } from "@/lib/gear/entries";
import {
  canUpgrade,
  holdsArtefacts,
  isConfirmed,
  type GearItem,
  type PlayerGear,
} from "@/lib/gear/gear";
import type { ReadTitle } from "@/lib/gear/screenshot/read-gear";
import { openGearReader, type GearReader } from "@/lib/gear/screenshot/reader";
import { ArtefactFields } from "./ArtefactFields";
import { GearItemPicker } from "./GearItemPicker";
import { LevelSelect } from "./LevelSelect";
import { PropertyFields } from "./PropertyFields";
import { loadCatalog } from "./use-catalog";

type Player = { uuid: string; name: string };

type Row = Omit<ReadTitle, "item"> & { item: GearItem | null; isOn: boolean };

type Shot = {
  id: number;
  file: File;
  status: "reading" | "read" | "failed";
  /** Empty until somebody says whose it is. */
  playerUuid: string;
  /** The owner's nickname as it was read. */
  owner: string | null;
  rows: Row[];
};

let lastShotId = 0;

const entryOf = ({ level, artefacts, totals }: Row, { id, kind }: GearItem) =>
  toEntry({
    id,
    level,
    ...(holdsArtefacts(kind) ? { artefacts, totals } : NO_CONTENTS),
  });

/** What is ready to be saved, or what is still missing. */
function prepare(shots: Shot[]): ScreenshotGear[] | string {
  const gear: ScreenshotGear[] = [];
  for (const { status, playerUuid, rows } of shots) {
    if (status === "reading") return "";
    const items: ScreenshotGear["items"] = [];
    for (const row of rows) {
      if (!row.isOn || !row.item) continue;
      const entry = entryOf(row, row.item);
      if (!entry) return "Выберите уровень улучшения";
      items.push(entry);
    }
    if (items.length === 0) continue;
    if (!playerUuid) return "Выберите игрока";
    gear.push({ playerUuid, items });
  }
  return gear;
}

export function GearScreenshots({
  players,
  fallbackUuid = "",
  knownGear,
  onClose,
}: {
  /** The players whose gear this viewer may change. */
  players: Player[];
  /** Whose the gear is if the screenshot doesn't say. */
  fallbackUuid?: string;
  /** What the site already has, for as many players as the page knows. */
  knownGear: Record<string, PlayerGear[]>;
  onClose: () => void;
}) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const reader = useRef<Promise<GearReader> | null>(null);

  useEffect(
    () => () => {
      reader.current?.then((opened) => opened.close()).catch(() => {});
      reader.current = null;
    },
    [],
  );

  const getReader = () =>
    (reader.current ??= loadCatalog()
      .then((catalog) =>
        openGearReader(
          catalog,
          players.map(({ name }) => name),
        ),
      )
      .catch((error) => {
        // Without a connection for example. The next screenshot tries again.
        reader.current = null;
        throw error;
      }));

  const change = (id: number, patch: Partial<Shot>) =>
    setShots((current) =>
      current.map((shot) => (shot.id === id ? { ...shot, ...patch } : shot)),
    );

  async function read({ id, file }: Shot) {
    try {
      const { titles, owner } = await (await getReader()).read(file);
      change(id, {
        status: "read",
        owner: owner?.read ?? null,
        playerUuid:
          players.find(({ name }) => name === owner?.name)?.uuid ??
          fallbackUuid,
        rows: titles.map((title) => ({ ...title, isOn: title.item !== null })),
      });
    } catch {
      change(id, { status: "failed" });
    }
  }

  async function pick(files: File[]) {
    const added = files.map((file): Shot => ({
      id: ++lastShotId,
      file,
      status: "reading",
      playerUuid: fallbackUuid,
      owner: null,
      rows: [],
    }));
    setShots((current) => [...current, ...added]);
    for (const shot of added) await read(shot);
  }

  const gear = prepare(shots);
  const isReady = Array.isArray(gear) && gear.length > 0;
  const itemCount = isReady
    ? gear.reduce((sum, { items }) => sum + items.length, 0)
    : 0;

  function save() {
    startSaving(async () => {
      const ok = await saveScreenshotGear(gear).catch(() => false);
      setHasFailed(!ok);
      if (ok) onClose();
    });
  }

  return (
    <Dialog
      title="Снаряжение со скриншотов"
      keepOpen={shots.length > 0}
      onClose={onClose}
    >
      <div className="text-[13px] leading-[1.45] text-muted">
        Подойдёт карточка предмета, экран снаряжения или инвентарь. С карточки
        контейнера читаются и артефакты, и итоговые характеристики. Если список
        не помещается, прокрутите его и добавьте ещё один снимок. Чем меньше
        сжата картинка, тем точнее.
      </div>
      <ScreenshotPicker
        hint="PNG или JPG, можно сразу несколько"
        disabled={isSaving}
        onPick={pick}
      />

      {shots.length > 0 && (
        <div className="flex min-h-20 flex-col gap-3 overflow-auto">
          {shots.map((shot) => (
            <ShotCard
              key={shot.id}
              shot={shot}
              players={players}
              known={knownGear[shot.playerUuid]}
              disabled={isSaving}
              onChange={(patch) => change(shot.id, patch)}
              onRemove={() =>
                setShots((current) =>
                  current.filter(({ id }) => id !== shot.id),
                )
              }
            />
          ))}
        </div>
      )}

      {hasFailed && (
        <div role="alert" className="text-[13px] text-tone-red-55">
          Не удалось сохранить. Обновите страницу и попробуйте ещё раз
        </div>
      )}
      <div className="flex items-center justify-end gap-2 pt-1">
        {typeof gear === "string" && gear && (
          <span className="mr-auto text-[12.5px] text-tone-amber-52">
            {gear}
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
          data-gear-save
          disabled={isSaving || !isReady}
          onClick={save}
          className={DIALOG_MAIN_BUTTON}
        >
          {isSaving
            ? "Сохраняю…"
            : itemCount > 0
              ? `Сохранить (${itemCount})`
              : "Сохранить"}
        </button>
      </div>
    </Dialog>
  );
}

function ShotCard({
  shot,
  players,
  known,
  disabled,
  onChange,
  onRemove,
}: {
  shot: Shot;
  players: Player[];
  known: PlayerGear[] | undefined;
  disabled: boolean;
  onChange: (patch: Partial<Shot>) => void;
  onRemove: () => void;
}) {
  const { file, status, playerUuid, owner, rows } = shot;
  const player = players.find(({ uuid }) => uuid === playerUuid);
  const changeRow = (index: number, patch: Partial<Row>) =>
    onChange({
      rows: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    });

  return (
    <section
      data-gear-shot={file.name}
      className="flex-none overflow-hidden rounded-md border border-solid border-line"
    >
      <div className="flex items-center gap-3 border-b border-solid border-line-soft bg-head px-3 py-2">
        <Preview file={file} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {players.length > 1 ? (
            <select
              value={playerUuid}
              disabled={disabled || status === "reading"}
              aria-label={`Чьё снаряжение: ${file.name}`}
              onChange={(event) => onChange({ playerUuid: event.target.value })}
              className="h-8 w-full max-w-60 rounded-md border border-solid border-edge-217 bg-surface px-2 text-[13.5px] font-medium text-ink outline-none focus:border-ink"
            >
              {!player && <option value="">Чьё снаряжение?</option>}
              {players.map(({ uuid, name }) => (
                <option key={uuid} value={uuid}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <span className="truncate text-sm font-medium">{player?.name}</span>
          )}
          {owner && owner !== player?.name && (
            <span className="truncate text-[12px] text-tone-amber-52">
              Ник на скриншоте: {owner}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={disabled}
          aria-label={`Убрать скриншот ${file.name}`}
          title="Убрать"
          onClick={onRemove}
          className="size-8 flex-none cursor-pointer rounded-md border-0 bg-transparent text-[15px] text-muted hover:text-ink disabled:opacity-50"
        >
          ✕
        </button>
      </div>

      {status === "reading" && (
        <div role="status" className="px-3 py-3 text-[13px] text-muted">
          Распознаю… При первом запуске загружается распознаватель, около 20 МБ.
        </div>
      )}
      {status === "failed" && (
        <div role="alert" className="px-3 py-3 text-[13px] text-tone-red-55">
          Не удалось распознать. Проверьте интернет и добавьте скриншот ещё раз
        </div>
      )}
      {status === "read" && rows.length === 0 && (
        <div className="px-3 py-3 text-[13px] text-muted">
          Названий предметов не нашлось. Нужен снимок без сильного сжатия, где
          видно название и уровень.
        </div>
      )}
      {rows.map((row, index) => (
        <TitleRow
          key={index}
          row={row}
          known={known}
          disabled={disabled}
          onChange={(patch) => changeRow(index, patch)}
        />
      ))}
    </section>
  );
}

const NOTICE = "text-tone-amber-52";
const NEWS = "text-tone-green-52";

/** How a title compares with what the site already has. */
function describe(row: Row, known?: PlayerGear[]) {
  const { item, level } = row;
  if (!item) return { text: level ? `+${level}` : "", className: "text-muted" };
  if (!row.isSure) return { text: "проверьте", className: NOTICE };
  if (!known) return { text: "", className: "" };
  const saved = known.find(({ id }) => id === item.id);
  if (!saved) return { text: "новое", className: NEWS };
  if (level !== null && level > saved.level) {
    return { text: `было +${saved.level}`, className: NEWS };
  }
  const before = toEntry(saved);
  const seen = entryOf(row, item);
  if (before && seen) {
    const after = mergeContents(before, seen);
    const count = before.artefacts.length;
    if (after.artefacts.length < count) {
      return { text: `было артефактов: ${count}`, className: NOTICE };
    }
    if (JSON.stringify(after.artefacts) !== JSON.stringify(before.artefacts)) {
      return { text: "другие артефакты", className: NEWS };
    }
    if (JSON.stringify(after.totals) !== JSON.stringify(before.totals)) {
      return { text: "новые характеристики", className: NEWS };
    }
    // The list on a card scrolls, so a part of what is known doesn't replace it.
    if (seen.artefacts.length > 0 && seen.artefacts.length < count) {
      return { text: `останется артефактов: ${count}`, className: NOTICE };
    }
  }
  return isConfirmed(saved)
    ? { text: "уже есть", className: "text-muted" }
    : { text: "будет подтверждено", className: NEWS };
}

function TitleRow({
  row,
  known,
  disabled,
  onChange,
}: {
  row: Row;
  known: PlayerGear[] | undefined;
  disabled: boolean;
  onChange: (patch: Partial<Row>) => void;
}) {
  const { text, item, skin, level, artefacts, totals, isOn } = row;
  const totalCount = Object.keys(totals).length;
  const status = describe(row, known);
  const name = item?.name ?? text;

  return (
    <div
      data-gear-title={name}
      className="flex flex-col gap-1.5 border-b border-solid border-line-soft px-3 py-2 last:border-b-0"
    >
      <div className="flex items-center gap-2.5">
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            checked={isOn}
            disabled={disabled || !item}
            onChange={() => onChange({ isOn: !isOn })}
            className="m-0 flex-none accent-ink"
          />
          <span className="min-w-0 flex-1">
            <span
              className={`line-clamp-3 text-sm leading-tight ${item ? "font-medium" : "text-muted"}`}
            >
              {name}
            </span>
            {skin && (
              <span className="block truncate text-[12px] text-muted">
                скин {skin}
              </span>
            )}
          </span>
        </label>
        <span className={`flex-none text-[12px] ${status.className}`}>
          {status.text}
        </span>
        {item && canUpgrade(item.kind) && (
          <LevelSelect
            name={name}
            level={level}
            disabled={disabled}
            onChange={(chosen) => onChange({ level: chosen, isSure: true })}
          />
        )}
      </div>
      {item && artefacts.length > 0 && holdsArtefacts(item.kind) && (
        <div className="pl-6">
          <ArtefactFields
            container={name}
            artefacts={artefacts}
            disabled={disabled}
            onChange={(changed) => onChange({ artefacts: changed })}
          />
        </div>
      )}
      {item && totalCount > 0 && holdsArtefacts(item.kind) && (
        <details open className="pl-6">
          <summary className="w-fit cursor-pointer text-[12.5px] text-muted hover:text-ink">
            Итоговые характеристики: {totalCount}
          </summary>
          <div className="pt-1.5">
            <PropertyFields
              container={name}
              totals={totals}
              disabled={disabled}
              onChange={(changed) => onChange({ totals: changed })}
            />
          </div>
        </details>
      )}
      {!item && (
        <GearItemPicker
          label={`Что это: ${text}`}
          placeholder="Нет в справочнике. Найдите предмет"
          onPick={(picked) =>
            onChange({
              item: picked,
              isOn: true,
              isSure: true,
              level: canUpgrade(picked.kind) ? level : 0,
            })
          }
        />
      )}
    </div>
  );
}

function Preview({ file }: { file: File }) {
  const show = useCallback(
    (link: HTMLAnchorElement | null) => {
      if (!link) return;
      const url = URL.createObjectURL(file);
      link.href = url;
      link.style.backgroundImage = `url(${url})`;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  return (
    <a
      ref={show}
      target="_blank"
      title="Открыть скриншот"
      aria-label={`Открыть скриншот ${file.name}`}
      className="h-12 w-20 flex-none rounded-[5px] border border-solid border-line bg-cover bg-center"
    />
  );
}
