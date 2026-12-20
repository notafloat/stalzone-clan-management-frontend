"use client";

import { useState, useTransition } from "react";
import { INLINE_FIELD } from "@/components/ui/styles";
import { MAX_NOTE_LENGTH } from "@/lib/members/members";

/** Saves on Enter or when leaving the field, and marks the field if saving fails. */
export function NoteField({
  initialValue,
  label,
  updatedBy,
  onSave,
}: {
  initialValue: string;
  label: string;
  updatedBy?: string;
  onSave: (value: string) => Promise<boolean>;
}) {
  const [value, setValue] = useState(initialValue);
  const [saved, setSaved] = useState(initialValue);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();

  function save() {
    if (value === saved) return;
    startSaving(async () => {
      const ok = await onSave(value).catch(() => false);
      setHasFailed(!ok);
      if (ok) setSaved(value);
    });
  }

  return (
    <input
      value={value}
      maxLength={MAX_NOTE_LENGTH}
      placeholder="—"
      aria-label={label}
      title={
        hasFailed
          ? "Не удалось сохранить"
          : // The text too, as it may not fit.
            [value, updatedBy && `Изменил: ${updatedBy}`]
              .filter(Boolean)
              .join("\n")
      }
      aria-invalid={hasFailed}
      disabled={isSaving}
      onChange={(change) => setValue(change.target.value)}
      onBlur={save}
      onKeyDown={(key) => {
        if (key.key === "Enter") key.currentTarget.blur();
      }}
      className={`${INLINE_FIELD} h-8 w-full px-2 text-body-medium text-ellipsis`}
    />
  );
}
