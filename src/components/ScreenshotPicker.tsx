"use client";

import { useEffect, useEffectEvent } from "react";

/** Takes images from a file dialog, and dropped or pasted anywhere on the page. */
export function ScreenshotPicker({
  hint,
  disabled,
  onPick,
}: {
  hint: string;
  disabled: boolean;
  onPick: (images: File[]) => void;
}) {
  const pick = useEffectEvent((files: Iterable<File> | null | undefined) => {
    const images = [...(files ?? [])].filter(({ type }) =>
      type.startsWith("image/"),
    );
    if (images.length > 0 && !disabled) onPick(images);
    return images.length > 0;
  });

  useEffect(() => {
    function paste(event: ClipboardEvent) {
      if (pick(event.clipboardData?.files)) event.preventDefault();
    }
    // Without these the browser would leave the page to show a dropped file.
    function allowDrop(event: DragEvent) {
      event.preventDefault();
    }
    function drop(event: DragEvent) {
      event.preventDefault();
      pick(event.dataTransfer?.files);
    }
    window.addEventListener("paste", paste);
    window.addEventListener("dragover", allowDrop);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("paste", paste);
      window.removeEventListener("dragover", allowDrop);
      window.removeEventListener("drop", drop);
    };
  }, []);

  return (
    <label className="flex cursor-pointer flex-col items-center gap-1 rounded-md border border-dashed border-outline state-layer px-4 py-5 text-center text-body-medium text-on-surface-variant">
      <span className="font-medium text-on-surface">
        Выберите, перетащите или вставьте (Ctrl+V) скриншоты
      </span>
      <span className="text-body-small text-on-surface-variant">{hint}</span>
      <input
        type="file"
        multiple
        accept="image/*"
        aria-label="Скриншоты"
        disabled={disabled}
        onChange={(event) => {
          const images = [...(event.target.files ?? [])];
          event.target.value = "";
          if (images.length > 0) onPick(images);
        }}
        className="sr-only"
      />
    </label>
  );
}
