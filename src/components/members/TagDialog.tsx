"use client";

import { useState, useTransition } from "react";
import { saveMemberTags } from "@/app/members/actions";
import { Dialog } from "@/components/Dialog";
import { FilterChip } from "@/components/ui/FilterChip";
import { button, TEXT_FIELD } from "@/components/ui/styles";
import {
  hasTag,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  sameTag,
  withTag,
} from "@/lib/members/tags";

/** Only ever rendered for those with access to tags. */
export function TagDialog({
  name,
  tags,
  known,
  onClose,
}: {
  name: string;
  tags: string[];
  /** What to offer: the presets and the tags other players have. */
  known: string[];
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(tags);
  const [text, setText] = useState("");
  const [hasFailed, setHasFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();

  // What is typed counts as well, so that "Сохранить" works without "Добавить" first.
  const isFull = selected.length >= MAX_TAGS;
  const next = isFull ? selected : withTag(selected, text);
  const isChanged = next.join("\n") !== tags.join("\n");

  function add() {
    setSelected(next);
    setText("");
  }

  function save() {
    startSaving(async () => {
      const isSaved = await saveMemberTags(name, next).catch(() => false);
      setHasFailed(!isSaved);
      if (isSaved) onClose();
    });
  }

  return (
    <Dialog
      title={`Пометки: ${name}`}
      keepOpen={isChanged || isSaving}
      onClose={onClose}
    >
      <div className="flex flex-wrap gap-2">
        {selected.reduce(withTag, known).map((tag) => {
          const isSelected = hasTag(selected, tag);
          return (
            <FilterChip
              key={tag}
              isSelected={isSelected}
              disabled={isSaving || (isFull && !isSelected)}
              onClick={() =>
                setSelected(
                  isSelected
                    ? selected.filter((other) => !sameTag(other, tag))
                    : [...selected, tag],
                )
              }
            >
              {tag}
            </FilterChip>
          );
        })}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
        className="flex gap-2"
      >
        <input
          value={text}
          maxLength={MAX_TAG_LENGTH}
          disabled={isSaving || isFull}
          onChange={(event) => setText(event.target.value)}
          placeholder="Свой текст"
          aria-label="Своя пометка"
          className={`${TEXT_FIELD} h-10 min-w-0 flex-1 px-3`}
        />
        <button
          type="submit"
          disabled={isSaving || isFull || !text.trim()}
          className={button("outlined")}
        >
          Добавить
        </button>
      </form>

      <div className="text-body-small text-on-surface-variant">
        До {MAX_TAGS} пометок, каждая до {MAX_TAG_LENGTH} символов. Их видит
        весь клан.
      </div>
      {hasFailed && (
        <div role="alert" className="text-body-medium text-error">
          Не удалось сохранить пометки
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          className={button("text")}
        >
          Отмена
        </button>
        <button
          type="button"
          disabled={!isChanged || isSaving}
          onClick={save}
          className={button("filled")}
        >
          {isSaving ? "Сохранение…" : "Сохранить"}
        </button>
      </div>
    </Dialog>
  );
}
