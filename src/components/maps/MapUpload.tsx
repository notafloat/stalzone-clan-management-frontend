"use client";

import { useState, type FormEvent } from "react";
import { Dialog } from "@/components/Dialog";
import { button, TEXT_FIELD } from "@/components/ui/styles";
import {
  MAX_MAP_FILE_BYTES,
  MAX_MAP_NAME_LENGTH,
  type GameMap,
} from "@/lib/maps/maps";

const ERRORS: Record<string, string> = {
  bad_image: "Этот файл не подходит: нужна картинка PNG, JPG или WEBP",
  bad_name: "Введите название карты",
  too_large: "Файл слишком большой: максимум 10 МБ",
  too_many: "Загружено слишком много карт: сначала удалите лишние",
  forbidden: "Загружать карты могут офицеры и выше",
};
const FAILED = "Не удалось загрузить карту. Попробуйте ещё раз";

export function MapUpload({
  buttonClassName,
  onUploaded,
}: {
  buttonClassName: string;
  onUploaded: (map: GameMap) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>();
  const [isSending, setIsSending] = useState(false);

  function close() {
    setIsOpen(false);
    setName("");
    setFile(null);
    setError(undefined);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || isSending) return;
    if (file.size > MAX_MAP_FILE_BYTES) {
      setError(ERRORS.too_large);
      return;
    }
    setIsSending(true);
    setError(undefined);
    const body = new FormData();
    body.set("name", name);
    body.set("file", file);
    const response = await fetch("/api/maps", { method: "POST", body }).catch(
      () => null,
    );
    const result = await response?.json().catch(() => null);
    setIsSending(false);
    if (response?.ok && result?.map) {
      close();
      onUploaded(result.map);
    } else {
      setError(ERRORS[result?.error] ?? FAILED);
    }
  }

  return (
    <>
      <button
        type="button"
        data-map-upload
        onClick={() => setIsOpen(true)}
        className={buttonClassName}
      >
        Загрузить карту
      </button>
      {isOpen && (
        <Dialog
          title="Загрузить карту"
          keepOpen={isSending || file !== null}
          onClose={close}
        >
          <form onSubmit={submit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-body-medium text-on-surface-variant">
              Файл
              <input
                type="file"
                required
                accept="image/png,image/jpeg,image/webp"
                aria-label="Файл карты"
                onChange={(event) => {
                  const picked = event.target.files?.[0] ?? null;
                  setFile(picked);
                  if (picked && !name) {
                    setName(
                      picked.name
                        .replace(/\.[^.]+$/, "")
                        .slice(0, MAX_MAP_NAME_LENGTH),
                    );
                  }
                }}
                className="text-body-medium text-on-surface file:mr-3 file:h-8 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary-container file:px-3.5 file:text-label-large file:text-on-secondary-container"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-body-medium text-on-surface-variant">
              Название
              <input
                required
                value={name}
                maxLength={MAX_MAP_NAME_LENGTH}
                aria-label="Название карты"
                onChange={(event) => setName(event.target.value)}
                className={`${TEXT_FIELD} h-10 px-3`}
              />
            </label>
            <div className="text-body-small text-on-surface-variant">
              PNG, JPG или WEBP, до 10 МБ. Большие картинки уменьшаются до 2000
              пикселей по длинной стороне.
            </div>
            {error && (
              <div role="alert" className="text-body-medium text-error">
                {error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={close} className={button("text")}>
                Отмена
              </button>
              <button
                type="submit"
                disabled={!file || !name.trim() || isSending}
                className={button("filled")}
              >
                {isSending ? "Загрузка…" : "Загрузить"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
