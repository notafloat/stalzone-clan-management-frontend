"use client";

import { useEffect, useState } from "react";
import type { KvMark } from "@/lib/kv/kv";
import {
  findNames,
  pickStats,
  STAT_COLUMNS,
  type BattleStats,
} from "@/lib/kv/match-names";
import { readScoreboards, type ReadProgress } from "@/lib/kv/scoreboard";
import type { KvPlayer } from "@/lib/kv/store";
import type { MarkUpdates } from "./KvView";

const STAGES = [0, 1, 2];
const MAX_FILES = 6;
const COLUMN_LABELS: Record<(typeof STAT_COLUMNS)[number], string> = {
  kills: "У",
  deaths: "С",
  assists: "П",
  treasury: "Казна",
  score: "Счёт",
};
const COLUMN_TITLES: Record<(typeof STAT_COLUMNS)[number], string> = {
  kills: "Убийства",
  deaths: "Смерти",
  assists: "Помощь",
  treasury: "Казна",
  score: "Счёт",
};

type Found = { uuid: string; name: string; read: string | null };
type Draft = Record<(typeof STAT_COLUMNS)[number], string>;

export type ImportedStats = {
  stage: number;
  rows: Record<string, BattleStats>;
};

const emptyDraft = (): Draft =>
  Object.fromEntries(STAT_COLUMNS.map((column) => [column, ""])) as Draft;

function toStats(draft: Draft | undefined): BattleStats | null {
  if (!draft) return null;
  const values = STAT_COLUMNS.map((column) => draft[column].trim());
  if (values.some((value) => !/^\d+$/.test(value))) return null;
  return Object.fromEntries(
    STAT_COLUMNS.map((column, i) => [column, Number(values[i])]),
  ) as BattleStats;
}

export function KvScreenshotImport({
  players,
  marks,
  buttonClassName,
  onApply,
}: {
  players: KvPlayer[];
  marks: MarkUpdates;
  buttonClassName: string;
  onApply: (
    updates: MarkUpdates,
    stats: ImportedStats | null,
    message: string,
  ) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [stage, setStage] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<ReadProgress | null>(null);
  const [results, setResults] = useState<Found[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [keepStats, setKeepStats] = useState(true);
  const [othersOff, setOthersOff] = useState(false);
  const [error, setError] = useState<string>();

  const addFiles = (added: File[]) => {
    const images = added.filter((file) => file.type.startsWith("image/"));
    if (images.length === 0) return;
    setFiles((current) => [...current, ...images].slice(0, MAX_FILES));
    setResults(null);
    setError(undefined);
  };

  useEffect(() => {
    if (!isOpen) return;
    function handlePaste(event: ClipboardEvent) {
      const pasted = [...(event.clipboardData?.files ?? [])];
      if (pasted.length) {
        event.preventDefault();
        addFiles(pasted);
      }
    }
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [isOpen]);

  function close() {
    setIsOpen(false);
    setFiles([]);
    setResults(null);
    setDrafts({});
    setProgress(null);
    setError(undefined);
    setOthersOff(false);
  }

  async function read() {
    setError(undefined);
    setResults(null);
    try {
      const lines = await readScoreboards(files, setProgress);
      const found = findNames(
        lines,
        players.map(({ name }) => name),
      );
      const list = players
        .map(({ uuid, name }) => ({
          uuid,
          name,
          read: found.get(name)?.read ?? null,
        }))
        .sort(
          (a, b) =>
            Number(b.read !== null) - Number(a.read !== null) ||
            a.name.localeCompare(b.name, "ru"),
        );
      const nextDrafts: Record<string, Draft> = {};
      for (const { uuid, name } of list) {
        const stats = pickStats(found.get(name)?.rows ?? []);
        nextDrafts[uuid] = stats
          ? (Object.fromEntries(
              STAT_COLUMNS.map((column) => [column, String(stats[column])]),
            ) as Draft)
          : emptyDraft();
      }
      setResults(list);
      setDrafts(nextDrafts);
      setSelected(
        new Set(list.filter(({ read }) => read).map(({ uuid }) => uuid)),
      );
    } catch {
      setError(
        "Не удалось распознать скриншот. Проверьте интернет: при первом запуске загружается распознаватель (около 20 МБ)",
      );
    } finally {
      setProgress(null);
    }
  }

  const statsToSave = () => {
    const rows: Record<string, BattleStats> = {};
    for (const uuid of selected) {
      const stats = toStats(drafts[uuid]);
      if (stats) rows[uuid] = stats;
    }
    return rows;
  };

  function apply() {
    const updates: MarkUpdates = {};
    let present = 0;
    let absent = 0;
    for (const { uuid } of players) {
      const mark: KvMark = marks[uuid];
      if (selected.has(uuid)) {
        if (mark.stages[stage] === "in" && !mark.absence) continue;
        updates[uuid] = {
          ...mark,
          absence: "",
          stages: mark.stages.map((value, i) => (i === stage ? "in" : value)),
        };
        present++;
      } else if (othersOff && !mark.absence && !mark.stages[stage]) {
        updates[uuid] = {
          ...mark,
          stages: mark.stages.map((value, i) => (i === stage ? "off" : value)),
        };
        absent++;
      }
    }
    const rows = keepStats ? statsToSave() : {};
    const statsCount = Object.keys(rows).length;
    const parts = [`«Был» — ${present}`];
    if (othersOff) parts.push(`«Не был» — ${absent}`);
    if (statsCount) parts.push(`статистика — ${statsCount}`);
    onApply(
      updates,
      statsCount ? { stage, rows } : null,
      `Этап ${stage + 1} по скриншоту: ${parts.join(", ")}`,
    );
    close();
  }

  const isReading = progress !== null;
  const segment = (isOn: boolean) =>
    `h-8 flex-1 cursor-pointer rounded-[5px] border-0 text-[13px] font-medium ${
      isOn
        ? "bg-surface text-ink shadow-[0_1px_2px_rgba(23,25,30,0.14)]"
        : "bg-transparent text-ink-soft"
    }`;
  const foundCount = results?.filter(({ read }) => read).length ?? 0;
  const statsCount = Object.keys(statsToSave()).length;
  const statsGrid =
    "grid grid-cols-[repeat(3,40px)_minmax(64px,1fr)_minmax(56px,1fr)] gap-1";

  return (
    <>
      <button
        type="button"
        data-kv-screenshot
        onClick={() => setIsOpen(true)}
        className={buttonClassName}
      >
        Скриншот этапа
      </button>
      {isOpen && (
        <>
          <div
            onClick={isReading ? undefined : close}
            className="fixed inset-0 z-50 bg-[rgba(23,25,30,0.32)]"
          />
          <div
            role="dialog"
            aria-label="Отметить этап по скриншоту"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              addFiles([...event.dataTransfer.files]);
            }}
            className="fixed top-1/2 left-1/2 z-51 flex max-h-[90vh] w-[min(620px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-xl border border-solid border-line-227 bg-surface p-5 text-ink shadow-[0_10px_30px_rgba(23,25,30,0.25)]"
          >
            <div className="text-lg font-semibold">
              Отметить этап по скриншоту
            </div>
            <div className="text-[13px] leading-[1.45] text-muted">
              Сводка с поля боя со списком вашего клана. Если игроки не
              поместились на один скриншот, добавьте несколько.
            </div>

            <div className="flex gap-0.5 rounded-[7px] bg-track p-0.75">
              {STAGES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={stage === value}
                  disabled={isReading}
                  onClick={() => setStage(value)}
                  className={segment(stage === value)}
                >
                  Этап {value + 1}
                </button>
              ))}
            </div>

            <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-dim-197 px-4 py-5 text-center text-[13.5px] text-ink-soft hover:bg-hover">
              <span className="font-medium text-ink">
                Выберите, перетащите или вставьте (Ctrl+V) скриншоты
              </span>
              <span className="text-[12.5px] text-muted">
                {files.length
                  ? files.map(({ name }) => name).join(", ")
                  : "PNG или JPG"}
              </span>
              <input
                type="file"
                multiple
                accept="image/*"
                aria-label="Скриншоты"
                disabled={isReading}
                onChange={(event) => {
                  addFiles([...(event.target.files ?? [])]);
                  event.target.value = "";
                }}
                className="sr-only"
              />
            </label>

            {files.length > 0 && !results && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isReading}
                  onClick={read}
                  className="h-9 cursor-pointer rounded-md border border-solid border-ink bg-ink px-3.5 text-[13.5px] font-semibold text-on-ink disabled:cursor-default disabled:opacity-60"
                >
                  {isReading
                    ? `Распознаю… ${progress.done} из ${progress.total}`
                    : "Распознать"}
                </button>
                <button
                  type="button"
                  disabled={isReading}
                  onClick={() => setFiles([])}
                  className="h-9 cursor-pointer rounded-md border-0 bg-transparent px-2 text-[13px] text-muted hover:text-ink"
                >
                  Убрать файлы
                </button>
              </div>
            )}
            {isReading && (
              <div className="text-[12.5px] text-muted">
                Распознавание идёт в браузере и может занять до минуты.
              </div>
            )}
            {error && (
              <div role="alert" className="text-[13px] text-tone-red-55">
                {error}
              </div>
            )}

            {results && (
              <>
                <div className="text-[13.5px]">
                  Найдено на скриншоте:{" "}
                  <span className="font-semibold">{foundCount}</span> из{" "}
                  {players.length}. Отмеченным поставится «Был» на этапе{" "}
                  {stage + 1}. Проверьте цифры: в них бывают ошибки
                  распознавания.
                </div>
                <div className="flex max-h-80 flex-col overflow-auto rounded-md border border-solid border-line-soft">
                  {results.map(({ uuid, name, read }) => {
                    const isSelected = selected.has(uuid);
                    const draft = drafts[uuid] ?? emptyDraft();
                    return (
                      <div
                        key={uuid}
                        data-kv-found={name}
                        className="flex flex-col gap-1.5 border-b border-solid border-line-soft px-3 py-2 last:border-b-0"
                      >
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              const next = new Set(selected);
                              if (next.has(uuid)) next.delete(uuid);
                              else next.add(uuid);
                              setSelected(next);
                            }}
                            className="m-0 accent-ink"
                          />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {name}
                          </span>
                          <span
                            className={`flex-none text-[12px] ${read ? "text-tone-green-52" : "text-dim-163"}`}
                          >
                            {read ? `прочитано «${read}»` : "не найден"}
                          </span>
                        </label>
                        {isSelected && keepStats && (
                          <div className={`${statsGrid} pl-6`}>
                            {STAT_COLUMNS.map((column) => (
                              <input
                                key={column}
                                value={draft[column]}
                                inputMode="numeric"
                                placeholder={COLUMN_LABELS[column]}
                                title={COLUMN_TITLES[column]}
                                aria-label={`${COLUMN_TITLES[column]}: ${name}`}
                                onChange={(event) => {
                                  const value = event.target.value.replace(
                                    /\D/g,
                                    "",
                                  );
                                  setDrafts((current) => ({
                                    ...current,
                                    [uuid]: {
                                      ...(current[uuid] ?? emptyDraft()),
                                      [column]: value,
                                    },
                                  }));
                                }}
                                className="h-7.5 min-w-0 rounded-[5px] border border-solid border-edge-217 bg-surface px-1.5 font-jetbrains-mono text-[12.5px] text-ink outline-none focus:border-ink"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-soft">
                  <input
                    type="checkbox"
                    checked={keepStats}
                    onChange={() => setKeepStats(!keepStats)}
                    className="m-0 accent-ink"
                  />
                  Сохранить статистику боя (У / С / П / казна / счёт)
                  {keepStats && ` — для ${statsCount}`}
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-soft">
                  <input
                    type="checkbox"
                    checked={othersOff}
                    onChange={() => setOthersOff(!othersOff)}
                    className="m-0 accent-ink"
                  />
                  Остальным без отметки на этом этапе поставить «Не был»
                </label>
              </>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isReading}
                onClick={close}
                className="h-9 cursor-pointer rounded-md border border-solid border-edge-217 bg-surface px-3.5 text-[13.5px] hover:bg-hover disabled:opacity-50"
              >
                Отмена
              </button>
              {results && (
                <button
                  type="button"
                  onClick={apply}
                  className="h-9 cursor-pointer rounded-md border border-solid border-ink bg-ink px-3.5 text-[13.5px] font-semibold text-on-ink"
                >
                  Отметить ({selected.size})
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
