"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { CHECK } from "@/components/ui/icons";
import { ModalSheet, SheetHeader } from "@/components/ui/ModalSheet";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import { DEFAULT_SEED, type Theme } from "@/lib/theme";
import {
  chooseSeed,
  chooseTheme,
  loadColorSchemes,
  useSeed,
  useTheme,
} from "@/lib/use-theme";

const THEMES: { value: Theme; label: string }[] = [
  { value: "dark", label: "Тёмная" },
  { value: "light", label: "Светлая" },
];

const SEEDS = [
  { seed: DEFAULT_SEED, label: "Кислотно-розовый" },
  { seed: "#d4ef6a", label: "Лайм" },
  { seed: "#4caf50", label: "Зелёный" },
  { seed: "#00bfa5", label: "Бирюзовый" },
  { seed: "#29b6f6", label: "Голубой" },
  { seed: "#3f6bff", label: "Синий" },
  { seed: "#8e5bff", label: "Фиолетовый" },
  { seed: "#e5393a", label: "Красный" },
  { seed: "#ff7a1a", label: "Оранжевый" },
  { seed: "#f2c200", label: "Жёлтый" },
  { seed: "#808080", label: "Серый" },
];

/** How the site looks in this browser: the theme, and the colour that all others are made from. */
export function ColorsSheet({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const seed = useSeed();
  const [hasFailed, setHasFailed] = useState(false);
  const isOwn = !SEEDS.some((option) => option.seed === seed);

  useEffect(() => {
    // If it fails, choosing a colour tries again and says so.
    loadColorSchemes().catch(() => {});
  }, []);

  function choose(next: string) {
    chooseSeed(next).then(
      () => setHasFailed(false),
      () => setHasFailed(true),
    );
  }

  return (
    <ModalSheet label="Цвета сайта" onClose={onClose}>
      <SheetHeader onClose={onClose}>
        <h2 className="text-title-large">Цвета сайта</h2>
      </SheetHeader>
      <div className="flex flex-col gap-6 px-4 pb-6">
        <section className="flex flex-col gap-2">
          <h3 className="text-title-small">Тема</h3>
          <SegmentedButton
            label="Тема"
            options={THEMES}
            value={theme ?? "dark"}
            onChange={chooseTheme}
          />
        </section>
        <section>
          <h3 className="mb-2 text-title-small">Исходный цвет</h3>
          <div className="grid grid-cols-4 gap-1">
            {SEEDS.map((option) => (
              <button
                key={option.seed}
                type="button"
                aria-pressed={option.seed === seed}
                onClick={() => choose(option.seed)}
                className={`${SWATCH} border-0 bg-transparent`}
              >
                <SwatchColor
                  color={option.seed}
                  isSelected={option.seed === seed}
                />
                {option.label}
              </button>
            ))}
            <OwnColor seed={seed} isSelected={isOwn} onChoose={choose} />
          </div>
          {hasFailed && (
            <p role="alert" className="mt-2 text-body-medium text-error">
              Не удалось применить цвет. Обновите страницу
            </p>
          )}
        </section>
        <p className="text-body-small text-pretty text-on-surface-variant">
          Из одного цвета получаются все остальные: фон, кнопки и выделение.
          Цвета званий и статусов не меняются. Выбор действует только в этом
          браузере.
        </p>
      </div>
    </ModalSheet>
  );
}

const SWATCH =
  "state-layer flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-md px-0.5 py-2 text-center text-body-small text-on-surface";

function SwatchColor({
  color,
  isSelected,
}: {
  color: string;
  isSelected: boolean;
}) {
  return (
    <span
      style={{ background: color }}
      className={`grid size-11 place-items-center rounded-full border border-solid border-outline-variant ${isSelected ? "outline-3 outline-offset-2 outline-primary" : ""}`}
    >
      {isSelected && (
        <span className="grid size-6 place-items-center rounded-full bg-inverse-surface text-inverse-on-surface">
          <Icon path={CHECK} size={18} />
        </span>
      )}
    </span>
  );
}

/** Any other colour, from the browser's own dialog. */
function OwnColor({
  seed,
  isSelected,
  onChoose,
}: {
  seed: string;
  isSelected: boolean;
  onChoose: (seed: string) => void;
}) {
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return (
    <label
      className={`${SWATCH} relative has-focus-visible:outline-3 has-focus-visible:outline-secondary`}
    >
      <SwatchColor
        color={
          isSelected
            ? seed
            : "conic-gradient(#e5393a, #f2c200, #4caf50, #29b6f6, #8e5bff, #e5393a)"
        }
        isSelected={isSelected}
      />
      Свой цвет
      <input
        type="color"
        value={seed}
        onChange={(event) => {
          // Dragging in the dialog sends more changes than the page can show.
          const { value } = event.target;
          cancelAnimationFrame(frame.current);
          frame.current = requestAnimationFrame(() => onChoose(value));
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </label>
  );
}
