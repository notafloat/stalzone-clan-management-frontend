"use client";

import {
  ARTEFACT_GRADES,
  gradeColor,
  MAX_ARTEFACTS,
  type ArtefactGrade,
  type DraftArtefact,
} from "@/lib/gear/gear";
import { GearItemPicker } from "./GearItemPicker";
import { LevelSelect } from "./LevelSelect";

/** What is in a container or backpack, to be corrected by hand. */
export function ArtefactFields({
  container,
  artefacts,
  disabled,
  onChange,
}: {
  container: string;
  artefacts: DraftArtefact[];
  disabled?: boolean;
  onChange: (artefacts: DraftArtefact[]) => void;
}) {
  const change = (index: number, patch: Partial<DraftArtefact>) =>
    onChange(
      artefacts.map((artefact, i) =>
        i === index ? { ...artefact, ...patch } : artefact,
      ),
    );

  return (
    <div className="flex flex-col gap-1.5">
      {artefacts.map((artefact, index) => (
        <div
          key={`${index} ${artefact.itemId}`}
          data-artefact={artefact.name}
          className="flex items-center gap-2"
        >
          <GradeSelect
            name={artefact.name}
            grade={artefact.grade}
            disabled={disabled}
            onChange={(grade) => change(index, { grade })}
          />
          <span
            title={artefact.name}
            className="line-clamp-2 min-w-0 flex-1 text-[13.5px] leading-tight"
          >
            {artefact.name}
          </span>
          <LevelSelect
            name={artefact.name}
            level={artefact.level}
            disabled={disabled}
            onChange={(level) => change(index, { level })}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label={`Убрать артефакт: ${artefact.name}`}
            title="Убрать"
            onClick={() => onChange(artefacts.filter((_, i) => i !== index))}
            className="size-7 flex-none cursor-pointer rounded-md border-0 bg-transparent text-[13px] text-muted hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            ✕
          </button>
        </div>
      ))}
      {artefacts.length < MAX_ARTEFACTS && (
        <GearItemPicker
          artefacts
          label={`Добавить артефакт: ${container}`}
          placeholder="Добавить артефакт"
          disabled={disabled}
          onPick={({ id, name }) =>
            onChange([
              ...artefacts,
              { itemId: id, name, level: null, grade: "white" },
            ])
          }
        />
      )}
    </div>
  );
}

/** A coloured square that opens the list of colours. */
function GradeSelect({
  name,
  grade,
  disabled,
  onChange,
}: {
  name: string;
  grade: ArtefactGrade;
  disabled?: boolean;
  onChange: (grade: ArtefactGrade) => void;
}) {
  return (
    <select
      value={grade}
      disabled={disabled}
      aria-label={`Цвет: ${name}`}
      title="Цвет названия в игре"
      onChange={(event) => onChange(event.target.value as ArtefactGrade)}
      className="size-5 flex-none cursor-pointer appearance-none rounded-sm border border-solid border-edge-217 text-transparent outline-none focus:border-ink disabled:opacity-50"
      style={{ backgroundColor: gradeColor(grade) }}
    >
      {ARTEFACT_GRADES.map(({ id, label }) => (
        <option key={id} value={id} className="bg-surface text-ink">
          {label}
        </option>
      ))}
    </select>
  );
}
