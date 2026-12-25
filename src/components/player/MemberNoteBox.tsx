"use client";

import { useState, useTransition } from "react";
import { saveMemberNote } from "@/app/members/actions";
import { TEXT_FIELD } from "@/components/ui/styles";
import { MAX_NOTE_LENGTH } from "@/lib/members/members";

/** Saves when leaving the field. Only ever rendered for those with access to notes. */
export function MemberNoteBox({
  name,
  initialValue,
}: {
  name: string;
  initialValue: string;
}) {
  const [value, setValue] = useState(initialValue);
  const [saved, setSaved] = useState(initialValue);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();

  function save() {
    if (value === saved) return;
    startSaving(async () => {
      const ok = await saveMemberNote(name, value).catch(() => false);
      setHasFailed(!ok);
      if (ok) setSaved(value);
    });
  }

  return (
    <div>
      <textarea
        value={value}
        maxLength={MAX_NOTE_LENGTH}
        rows={4}
        placeholder="Например: отпуск до 03.11"
        aria-label={`Заметка: ${name}`}
        aria-invalid={hasFailed}
        disabled={isSaving}
        onChange={(event) => setValue(event.target.value)}
        onBlur={save}
        className={`${TEXT_FIELD} block min-h-26 w-full resize-y px-3 py-2`}
      />
      {hasFailed && (
        <div role="alert" className="mt-2 text-body-small text-error">
          Не удалось сохранить заметку
        </div>
      )}
    </div>
  );
}
