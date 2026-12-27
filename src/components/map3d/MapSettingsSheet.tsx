"use client";

import { FilterChip } from "@/components/ui/FilterChip";
import { ModalSheet, SheetHeader } from "@/components/ui/ModalSheet";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import { button } from "@/components/ui/styles";
import {
  DEFAULT_SETTINGS,
  LIMITS,
  speedsOf,
  VIEW_STEPS,
  type MapSettings,
} from "@/lib/map3d/settings";
import { formatZooms, GUN, SCOPES } from "@/lib/map3d/weapons";

const formatNumber = (value: number) =>
  value.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const formatBonus = (value: number) =>
  value.toLocaleString("ru-RU", {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });

function Slider({
  label,
  unit,
  value,
  limits,
  format = formatNumber,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  limits: { min: number; max: number; step: number };
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-3 text-body-medium">
        {label}
        <span className="font-mono text-label-large">
          {format(value)} {unit}
        </span>
      </span>
      <input
        type="range"
        {...limits}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-8 w-full cursor-pointer accent-primary"
      />
    </label>
  );
}

const SECTION = "flex flex-col gap-3";
const HINT = "text-body-small text-pretty text-on-surface-variant";

export function MapSettingsSheet({
  settings,
  onChange,
  onClose,
}: {
  settings: MapSettings;
  onChange: (change: Partial<MapSettings>) => void;
  onClose: () => void;
}) {
  const { viewStep, viewMetres } = settings;
  const step = VIEW_STEPS.find(({ id }) => id === viewStep)!;
  const speeds = speedsOf(settings);

  return (
    <ModalSheet label="Настройки 3D-карты" onClose={onClose}>
      <SheetHeader onClose={onClose}>
        <h2 className="text-title-large">Настройки 3D-карты</h2>
      </SheetHeader>
      <div className="flex flex-col gap-7 px-4 pb-6">
        <section className={SECTION}>
          <h3 className="text-title-small">Дальность видимости</h3>
          <div className="flex flex-wrap gap-2">
            {VIEW_STEPS.map(({ id, label }) => (
              <FilterChip
                key={id}
                isSelected={id === viewStep}
                onClick={() => onChange({ viewStep: id })}
              >
                {label}
              </FilterChip>
            ))}
          </div>
          <Slider
            label={`«${step.label}» — это`}
            unit="м"
            value={viewMetres[viewStep]}
            limits={LIMITS.viewMetres}
            onChange={(metres) =>
              onChange({ viewMetres: { ...viewMetres, [viewStep]: metres } })
            }
          />
          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-body-medium">
            <input
              type="checkbox"
              checked={settings.seesBeyond}
              onChange={(event) =>
                onChange({ seesBeyond: event.target.checked })
              }
              className="size-5 flex-none cursor-pointer accent-primary"
            />
            Видеть дальше предела
          </label>
          <p className={HINT}>
            Ступени названы как в игре. Сколько в них метров, игра не говорит,
            поэтому числа примерные: сравните с игрой и поправьте ползунком. С
            галочкой всё за пределом видно, но в синих тонах, а граница отмечена
            линией. Без неё дальше предела ничего нет, как в игре.
          </p>
        </section>

        <section className={SECTION}>
          <h3 className="text-title-small">Прогулка</h3>
          <Slider
            label="Скорость передвижения"
            unit="%"
            value={settings.moveBonus}
            limits={LIMITS.moveBonus}
            format={formatBonus}
            onChange={(moveBonus) => onChange({ moveBonus })}
          />
          <Slider
            label="Скорость бега"
            unit="%"
            value={settings.runBonus}
            limits={LIMITS.runBonus}
            format={formatBonus}
            onChange={(runBonus) => onChange({ runBonus })}
          />
          <button
            type="button"
            disabled={!settings.moveBonus && !settings.runBonus}
            onClick={() => onChange({ moveBonus: 0, runBonus: 0 })}
            className={`${button("outlined", "small")} self-start`}
          >
            Без бонусов
          </button>
          <p className={HINT}>
            Выставьте сумму бонусов вашей сборки: характеристики названы как в
            игре. Сейчас это {formatNumber(speeds.walk)} м/с шагом и{" "}
            {formatNumber(speeds.run)} м/с бегом. Скорость без бонусов
            рассчитана по файлам игры и может немного отличаться. Присед — 40%
            от ходьбы, лёжа — 20%.
          </p>
        </section>

        <section className={SECTION}>
          <h3 className="text-title-small">Тросы и подъёмы</h3>
          <Slider
            label="Скорость на тросе"
            unit="м/с"
            value={settings.ropeSpeed}
            limits={LIMITS.ropeSpeed}
            onChange={(ropeSpeed) => onChange({ ropeSpeed })}
          />
          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-body-medium">
            <input
              type="checkbox"
              checked={settings.showsRopes}
              onChange={(event) =>
                onChange({ showsRopes: event.target.checked })
              }
              className="size-5 flex-none cursor-pointer accent-primary"
            />
            Подсвечивать на карте
          </label>
          <p className={HINT}>
            На прогулке подойдите к тросу и нажмите F. Скорость игра не
            называет, поэтому она примерная: сравните с игрой и поправьте.
          </p>
        </section>

        <section className={SECTION}>
          <h3 className="text-title-small">Камера</h3>
          <Slider
            label="Угол обзора"
            unit="°"
            value={settings.fov}
            limits={LIMITS.fov}
            onChange={(fov) => onChange({ fov })}
          />
          <Slider
            label="Чувствительность мыши"
            unit="×"
            value={settings.sensitivity}
            limits={LIMITS.sensitivity}
            onChange={(sensitivity) => onChange({ sensitivity })}
          />
          <Slider
            label="Скорость полёта"
            unit="м/с"
            value={settings.flySpeed}
            limits={LIMITS.flySpeed}
            onChange={(flySpeed) => onChange({ flySpeed })}
          />
        </section>

        <section className={SECTION}>
          <h3 className="text-title-small">Гранаты</h3>
          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-body-medium">
            <input
              type="checkbox"
              checked={settings.showsThrowLine}
              onChange={(event) =>
                onChange({ showsThrowLine: event.target.checked })
              }
              className="size-5 flex-none cursor-pointer accent-primary"
            />
            Показывать траекторию броска
          </label>
          <SegmentedButton
            label="Чьи гранаты"
            options={[
              { value: "allies", label: "Свои" },
              { value: "enemies", label: "Вражеские" },
            ]}
            value={settings.seenBy}
            onChange={(seenBy) => onChange({ seenBy })}
          />
          <p className={HINT}>
            В игре «Напалм», «Подорожник» и «Вонючка» выглядят по-разному у
            своих и у врагов. Здесь можно посмотреть на те и другие.
          </p>
        </section>

        <section className={SECTION}>
          <h3 className="text-title-small">Оружие</h3>
          <div
            role="group"
            aria-label="Прицел"
            className="flex flex-wrap gap-2"
          >
            {SCOPES.map(({ id, label, look, zooms }) => (
              <FilterChip
                key={id}
                isSelected={id === settings.scope}
                onClick={() => onChange({ scope: id })}
              >
                {label}
                {look !== "iron" && ` ${formatZooms(zooms)}`}
              </FilterChip>
            ))}
          </div>
          <Slider
            label="Скорость подствольной гранаты"
            unit="м/с"
            value={settings.roundSpeed}
            limits={LIMITS.roundSpeed}
            onChange={(roundSpeed) => onChange({ roundSpeed })}
          />
          <p className={HINT}>
            {GUN.label} — клавиша 5, прицелы на прогулке — T. Темп, разброс,
            отдача и кратность взяты из базы предметов игры. Скорости
            подствольной гранаты там нет: сравните, куда она падает в игре, и
            поправьте ползунком.
          </p>
        </section>

        <section className={SECTION}>
          <h3 className="text-title-small">Враги</h3>
          <SegmentedButton
            label="Когда враги стреляют"
            options={[
              { value: "seen", label: "Видят цель" },
              { value: "always", label: "Всегда" },
              { value: "off", label: "Никогда" },
            ]}
            value={settings.enemyFire}
            onChange={(enemyFire) => onChange({ enemyFire })}
          />
          <SegmentedButton
            label="Где показывать обзор врагов"
            options={[
              { value: "map", label: "Сверху и в полёте" },
              { value: "everywhere", label: "Везде" },
              { value: "off", label: "Нет" },
            ]}
            value={settings.enemyView}
            onChange={(enemyView) => onChange({ enemyView })}
          />
          <Slider
            label="Угол обзора врага"
            unit="°"
            value={settings.enemySector}
            limits={LIMITS.enemySector}
            onChange={(enemySector) => onChange({ enemySector })}
          />
          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-body-medium">
            <input
              type="checkbox"
              checked={settings.hasShotSound}
              onChange={(event) =>
                onChange({ hasShotSound: event.target.checked })
              }
              className="size-5 flex-none cursor-pointer accent-primary"
            />
            Звук выстрелов
          </label>
          <p className={HINT}>
            Красным — всё, что враг видит напрямую из головы, жёлтым — места,
            где он увидит только голову стоящего. Туда он и стреляет: «Видят
            цель» — когда там кто-то есть, «Всегда» — простреливает постоянно.
            Видит он не дальше вашей дальности прорисовки и не шире 110°, как и
            в игре. «Завеса» его закрывает, но цветом это не отмечается.
          </p>
        </section>

        <section className={SECTION}>
          <h3 className="text-title-small">Качество</h3>
          <SegmentedButton
            label="Качество"
            options={[
              { value: "full", label: "Полное" },
              { value: "light", label: "Лёгкое" },
            ]}
            value={settings.quality}
            onChange={(quality) => onChange({ quality })}
          />
          <p className={HINT}>
            Лёгкое — для телефонов и слабых видеокарт: вдали дома упрощены.
          </p>
        </section>

        <button
          type="button"
          onClick={() =>
            onChange({ ...DEFAULT_SETTINGS, quality: settings.quality })
          }
          className={`${button("text")} self-start`}
        >
          Сбросить все настройки
        </button>
      </div>
    </ModalSheet>
  );
}
