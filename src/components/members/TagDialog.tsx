"use client";

import { useState, useTransition } from "react";
import { saveMemberTags } from "@/app/members/actions";
import { Dialog, DIALOG_BUTTON, DIALOG_MAIN_BUTTON } from "@/components/Dialog";
import {
  hasTag,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  sameTag,
  tagClassName,
  withTag,
} from "@/lib/members/tags";

/** Only ever rendered for officers and above. */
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
      <div className="flex flex-wrap gap-1.5">
        {selected.reduce(withTag, known).map((tag) => {
          const isSelected = hasTag(selected, tag);
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={isSelected}
              disabled={isSaving || (isFull && !isSelected)}
              onClick={() =>
                setSelected(
                  isSelected
                    ? selected.filter((other) => !sameTag(other, tag))
                    : [...selected, tag],
                )
              }
              className={`h-8.5 cursor-pointer rounded-md border border-solid px-3 text-[13.5px] font-semibold disabled:cursor-default disabled:opacity-45 ${
                isSelected
                  ? `border-current ${tagClassName(tag)}`
                  : "border-edge-217 bg-surface text-ink-soft"
              }`}
            >
              {tag}
            </button>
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
          className="h-9 min-w-0 flex-1 rounded-md border border-solid border-edge-213 bg-surface px-2.5 text-[13.5px] outline-none placeholder:text-dim-179 focus:border-ink disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isSaving || isFull || !text.trim()}
          className={DIALOG_BUTTON}
        >
          Добавить
        </button>
      </form>

      <div className="text-[12.5px] leading-[1.45] text-muted">
        До {MAX_TAGS} пометок, каждая до {MAX_TAG_LENGTH} символов. Их видит
        весь клан.
      </div>
      {hasFailed && (
        <div role="alert" className="text-[13px] text-tone-red-52">
          Не удалось сохранить пометки
        </div>
      )}
      <div className="flex justify-end gap-2">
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
          disabled={!isChanged || isSaving}
          onClick={save}
          className={DIALOG_MAIN_BUTTON}
        >
          {isSaving ? "Сохранение…" : "Сохранить"}
        </button>
      </div>
    </Dialog>
  );
}
