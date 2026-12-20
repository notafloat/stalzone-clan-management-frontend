"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  applyTemplateToLineup,
  updateAbsenceRules,
  updateKvRules,
  updateTemplates,
} from "@/app/admin/actions";
import { Panel, PanelAsideText } from "@/components/clan/Panel";
import { LocalTime } from "@/components/LocalTime";
import { RankBadge, RankIcon } from "@/components/members/RankBadge";
import { FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { ADD, CHECK, REMOVE } from "@/components/ui/icons";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { SaveState } from "@/components/ui/SaveState";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import {
  button,
  ICON_BUTTON,
  INLINE_FIELD,
  TEXT_FIELD,
} from "@/components/ui/styles";
import {
  shortDate,
  WEEKDAYS_SHORT,
  weekdayDate,
  type KvWar,
} from "@/lib/kv/kv";
import {
  ABSENCE_STYLES,
  absenceFlag,
  CLAN_RANKS,
  playerPath,
  REGION,
  type MemberData,
} from "@/lib/members/members";
import { DAY_FORMS, pluralRu } from "@/lib/plural";
import {
  MAX_TEMPLATE_SQUAD_SIZE,
  type AbsenceRules,
  type KvRules,
  type SquadTemplate,
  type TemplateSettings,
} from "@/lib/settings/settings";
import { useSaveQueue } from "@/lib/use-save-queue";

const TABS = [
  { value: "templates", label: "Шаблоны отрядов" },
  { value: "inactivity", label: "Неактивность" },
  { value: "kv", label: "Явка на КВ" },
  { value: "access", label: "Доступ" },
] as const;
type TabId = (typeof TABS)[number]["value"];

const MAX_CRIT_DAYS = 60;
const TOOL_BUTTON = button("outlined", "small");
const ROW = "border-t border-solid border-outline-variant/50";
/** A link to the page that the panel is about. */
const PANEL_LINK = `${ROW} flex h-12 items-center gap-2 state-layer px-4 text-label-large text-primary no-underline -outline-offset-3`;
const MESSAGE =
  "rounded-md bg-surface-container-high px-4 py-3 text-body-medium";

/** A number with a button on each side. */
function Stepper({
  label,
  value,
  onStep,
  ...data
}: {
  label: string;
  value: number;
  onStep: (delta: 1 | -1) => void;
  "data-threshold"?: string;
}) {
  return (
    <div className="inline-flex h-10 flex-none items-center rounded-full bg-surface-container-high px-1">
      <button
        type="button"
        aria-label={`Уменьшить: ${label}`}
        onClick={() => onStep(-1)}
        className={`${ICON_BUTTON} size-8`}
      >
        <Icon path={REMOVE} size={20} />
      </button>
      <span {...data} className="w-9 text-center font-mono text-label-large">
        {value}
      </span>
      <button
        type="button"
        aria-label={`Увеличить: ${label}`}
        onClick={() => onStep(1)}
        className={`${ICON_BUTTON} size-8`}
      >
        <Icon path={ADD} size={20} />
      </button>
    </div>
  );
}

export function AdminView({
  initialTab,
  members,
  initialRules,
  initialKvRules,
  initialTemplates,
  eventName,
  wars,
}: {
  initialTab?: string;
  members: MemberData[];
  initialRules: AbsenceRules;
  initialKvRules: KvRules;
  initialTemplates: TemplateSettings;
  eventName: string;
  wars: KvWar[];
}) {
  const [tab, setTab] = useState<TabId>(
    TABS.find(({ value }) => value === initialTab)?.value ?? "templates",
  );

  return (
    <>
      <SegmentedButton
        label="Раздел настроек"
        options={TABS}
        value={tab}
        onChange={setTab}
      />
      {tab === "templates" && (
        <TemplatesTab initial={initialTemplates} eventName={eventName} />
      )}
      {tab === "inactivity" && (
        <InactivityTab initial={initialRules} members={members} />
      )}
      {tab === "kv" && <KvTab initial={initialKvRules} wars={wars} />}
      {tab === "access" && <AccessTab />}
    </>
  );
}

function TemplatesTab({
  initial,
  eventName,
}: {
  initial: TemplateSettings;
  eventName: string;
}) {
  const [settings, setSettings] = useState(initial);
  const [selectedId, setSelectedId] = useState(initial.templates[0].id);
  const [message, setMessage] = useState<string>();
  const nextId = useRef(0);
  const { enqueue, whenIdle, status } = useSaveQueue(updateTemplates);
  const { templates, defaultId } = settings;
  const selected =
    templates.find(({ id }) => id === selectedId) ?? templates[0];

  function change(next: TemplateSettings) {
    setSettings(next);
    enqueue(next);
  }
  function updateSelected(update: (template: SquadTemplate) => SquadTemplate) {
    change({
      ...settings,
      templates: templates.map((template) =>
        template.id === selected.id ? update(template) : template,
      ),
    });
  }
  function updateSquad(
    index: number,
    update: (
      squad: SquadTemplate["squads"][number],
    ) => SquadTemplate["squads"][number],
  ) {
    updateSelected((template) => ({
      ...template,
      squads: template.squads.map((squad, i) =>
        i === index ? update(squad) : squad,
      ),
    }));
  }
  function addTemplate() {
    nextId.current += 1;
    const id = `t${Date.now().toString(36)}${nextId.current}`;
    change({
      ...settings,
      templates: [
        ...templates,
        {
          id,
          name: "Новый шаблон",
          squads: [
            { name: "1 бой", size: 5 },
            { name: "запас", size: 5 },
          ],
        },
      ],
    });
    setSelectedId(id);
  }
  function removeTemplate() {
    if (templates.length < 2) {
      setMessage("Нужен хотя бы один шаблон");
      return;
    }
    const rest = templates.filter(({ id }) => id !== selected.id);
    change({
      templates: rest,
      defaultId: defaultId === selected.id ? rest[0].id : defaultId,
    });
    setSelectedId(rest[0].id);
    setMessage(`Шаблон «${selected.name}» удалён`);
  }
  async function applyToEvent() {
    const saved = await whenIdle();
    const ok = saved && (await applyTemplateToLineup(selected.id));
    setMessage(
      ok
        ? `«${selected.name}» применён к сбору ${eventName} — откройте «Отряды»`
        : "Не удалось применить шаблон. Обновите страницу",
    );
  }

  const row =
    "grid grid-cols-[20px_minmax(0,1fr)_116px_32px] items-center gap-2.5 px-4";

  return (
    <>
      {message && (
        <div role="status" className={MESSAGE}>
          {message}
        </div>
      )}
      <div className="flex flex-wrap items-start gap-4 medium:gap-5">
        <Panel
          title="Шаблоны"
          aside={<PanelAsideText>{templates.length}</PanelAsideText>}
          className="flex-[1_1_260px]"
        >
          <div>
            {templates.map((template) => {
              const seats = template.squads.reduce(
                (sum, { size }) => sum + size,
                0,
              );
              return (
                <button
                  key={template.id}
                  type="button"
                  aria-pressed={template.id === selected.id}
                  onClick={() => setSelectedId(template.id)}
                  className={`flex w-full cursor-pointer flex-col items-start gap-0.5 border-0 state-layer px-4 py-2.5 text-left -outline-offset-3 ${
                    template.id === selected.id
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-transparent"
                  }`}
                >
                  <span className="flex flex-wrap items-center gap-2 text-label-large">
                    {template.name || "Без названия"}
                    {template.id === defaultId && (
                      <span className="rounded-full bg-primary-container px-2 text-label-small text-on-primary-container">
                        по умолчанию
                      </span>
                    )}
                  </span>
                  <span className="text-body-small">
                    {template.squads.length}{" "}
                    {pluralRu(template.squads.length, [
                      "отряд",
                      "отряда",
                      "отрядов",
                    ])}{" "}
                    · {seats} {pluralRu(seats, ["место", "места", "мест"])}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={addTemplate}
            className={`${PANEL_LINK} w-full cursor-pointer bg-transparent`}
          >
            <Icon path={ADD} size={20} />
            Новый шаблон
          </button>
        </Panel>

        <section className="min-w-0 flex-[999_1_520px] overflow-hidden rounded-md bg-surface-container-low">
          <div className="px-4 pt-3 pb-2">
            <h2 className="text-label-medium text-on-surface-variant">
              Шаблон сбора
            </h2>
            <input
              value={selected.name}
              maxLength={40}
              aria-label="Название шаблона"
              onChange={(event) => {
                const name = event.target.value;
                updateSelected((template) => ({ ...template, name }));
              }}
              className={`${INLINE_FIELD} -mx-2 mt-0.5 h-10 w-[calc(100%+16px)] px-1.75 text-title-large`}
            />
          </div>
          <div
            className={`${row} h-9 text-label-medium text-on-surface-variant`}
          >
            <span>#</span>
            <span>Отряд</span>
            <span className="text-center">Мест</span>
            <span />
          </div>
          {selected.squads.map((squad, i) => (
            <div
              key={i}
              data-template-row={i}
              className={`${row} ${ROW} py-1.5`}
            >
              <span className="font-mono text-body-small text-on-surface-variant">
                {i + 1}
              </span>
              <input
                value={squad.name}
                maxLength={40}
                aria-label={`Название отряда ${i + 1}`}
                onChange={(event) => {
                  const name = event.target.value;
                  updateSquad(i, (current) => ({ ...current, name }));
                }}
                className={`${TEXT_FIELD} h-10 min-w-0 px-3`}
              />
              <Stepper
                label={`мест в отряде ${squad.name || i + 1}`}
                value={squad.size}
                onStep={(delta) =>
                  updateSquad(i, (current) => ({
                    ...current,
                    size: Math.min(
                      MAX_TEMPLATE_SQUAD_SIZE,
                      Math.max(1, current.size + delta),
                    ),
                  }))
                }
              />
              <RemoveButton
                label={`Убрать отряд ${squad.name || i + 1}`}
                onClick={() =>
                  updateSelected((template) => ({
                    ...template,
                    squads: template.squads.filter((_, j) => j !== i),
                  }))
                }
              />
            </div>
          ))}
          <div className={`${ROW} flex flex-wrap items-center gap-2 px-4 py-3`}>
            <button
              type="button"
              onClick={() =>
                updateSelected((template) => ({
                  ...template,
                  squads: [
                    ...template.squads,
                    { name: `Отряд ${template.squads.length + 1}`, size: 5 },
                  ],
                }))
              }
              className={button("tonal", "small")}
            >
              <Icon path={ADD} size={18} />
              Отряд
            </button>
            <div className="flex-1" />
            <button
              type="button"
              onClick={removeTemplate}
              className={button("danger", "small")}
            >
              Удалить
            </button>
            <button
              type="button"
              disabled={selected.id === defaultId}
              onClick={() => {
                change({ ...settings, defaultId: selected.id });
                setMessage(`«${selected.name}» — шаблон по умолчанию`);
              }}
              className={TOOL_BUTTON}
            >
              Сделать по умолчанию
            </button>
            <button
              type="button"
              onClick={applyToEvent}
              className={button("filled", "small")}
            >
              Применить к сбору
            </button>
          </div>
        </section>
      </div>
      <p className="max-w-190 text-body-small text-on-surface-variant">
        Шаблон по умолчанию используется, пока состав отрядов ещё не сохранён.
        «Применить к сбору» меняет отряды текущего сбора ({eventName}): игроки
        из отрядов с теми же названиями остаются на местах, остальные
        возвращаются в состав.
      </p>
      <SaveState status={status} />
    </>
  );
}

function InactivityTab({
  initial,
  members,
}: {
  initial: AbsenceRules;
  members: MemberData[];
}) {
  const [rules, setRules] = useState(initial);
  const { enqueue, status } = useSaveQueue(updateAbsenceRules);

  function change(patch: Partial<AbsenceRules>) {
    const next = { ...rules, ...patch };
    setRules(next);
    enqueue(next);
  }
  function step(key: "warn" | "crit", delta: number) {
    const value = rules[key] + delta;
    if (key === "warn" && (value < 1 || value >= rules.crit)) return;
    if (key === "crit" && (value <= rules.warn || value > MAX_CRIT_DAYS)) {
      return;
    }
    change({ [key]: value });
  }

  const flagged = members
    .map((member) => ({ member, flag: absenceFlag(member, rules) }))
    .filter(({ flag }) => flag !== null)
    .sort(
      (a, b) =>
        (b.member.daysSinceLastLogin ?? -1) -
        (a.member.daysSinceLastLogin ?? -1),
    );

  const ruleRow = (key: "warn" | "crit", flagKey: "warn" | "crit") => (
    <div className={`${ROW} flex flex-wrap items-center gap-2.5 px-4 py-3`}>
      <span
        className={`inline-flex min-w-25 justify-center rounded-full px-3 py-1 text-label-large first-letter:uppercase ${ABSENCE_STYLES[flagKey].className}`}
      >
        {ABSENCE_STYLES[flagKey].label}
      </span>
      <span className="text-body-medium text-on-surface-variant">после</span>
      <Stepper
        label={ABSENCE_STYLES[flagKey].label}
        value={rules[key]}
        onStep={(delta) => step(key, delta)}
        data-threshold={key}
      />
      <span className="text-body-medium text-on-surface-variant">
        {pluralRu(rules[key], ["дня", "дней", "дней"])} без входа
      </span>
    </div>
  );

  return (
    <div className="flex flex-wrap items-start gap-4.5">
      <Panel title="Правила" className="flex-[1_1_420px]">
        {ruleRow("warn", "warn")}
        {ruleRow("crit", "crit")}
        <div className={`${ROW} px-4 py-3.5`}>
          <div className="text-label-large">Не отмечать звания</div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {CLAN_RANKS.map(({ id, label }) => {
              const isOn = rules.exclude.includes(id);
              return (
                <FilterChip
                  key={id}
                  icon={<RankIcon rank={id} size={18} />}
                  isSelected={isOn}
                  onClick={() =>
                    change({
                      exclude: isOn
                        ? rules.exclude.filter((rank) => rank !== id)
                        : [...rules.exclude, id],
                    })
                  }
                >
                  {label}
                </FilterChip>
              );
            })}
          </div>
        </div>
        <div
          className={`${ROW} px-4 py-3 text-body-small text-on-surface-variant`}
        >
          Отметки видны в составе, в профиле и на странице клана. Последний вход
          проверяется при каждом запуске трекера, раз в 5 минут.
        </div>
      </Panel>

      <Panel
        title="Сейчас попадают"
        aside={<PanelAsideText>{flagged.length}</PanelAsideText>}
        className="flex-[1_1_380px]"
      >
        <div>
          {flagged.map(({ member, flag }) => {
            const days = member.daysSinceLastLogin;
            return (
              <Link
                key={member.name}
                href={playerPath(member.name)}
                data-flagged={member.name}
                className={`${ROW} grid min-h-14 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 state-layer px-4 py-2 text-on-surface no-underline -outline-offset-3`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-label-large">
                    {member.name}
                  </span>
                  <span className="block text-body-small text-on-surface-variant">
                    <span className="font-mono">
                      <LocalTime value={member.lastLogin} format="dateTime" />
                    </span>{" "}
                    ·{" "}
                    {days === null
                      ? "нет данных"
                      : `${days} ${pluralRu(days, DAY_FORMS)}`}
                  </span>
                </span>
                <RankBadge rank={member.rank} />
                {flag && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-label-medium ${ABSENCE_STYLES[flag].className}`}
                  >
                    {ABSENCE_STYLES[flag].label}
                  </span>
                )}
              </Link>
            );
          })}
          {flagged.length === 0 && (
            <div
              className={`${ROW} px-4 py-5 text-body-medium text-on-surface-variant`}
            >
              С такими порогами никто не попадает
            </div>
          )}
        </div>
        <Link href="/members?filter=attention" className={PANEL_LINK}>
          Открыть в составе
        </Link>
      </Panel>
      <SaveState status={status} />
    </div>
  );
}

function KvTab({ initial, wars }: { initial: KvRules; wars: KvWar[] }) {
  const [rules, setRules] = useState(initial);
  const [message, setMessage] = useState<string>();
  const { enqueue, status } = useSaveQueue(updateKvRules);
  const mandatoryCount = wars.filter(({ mandatory }) => mandatory).length;

  function toggle(day: number) {
    const isOn = rules.mandatory.includes(day);
    if (isOn && rules.mandatory.length === 1) {
      setMessage("Нужен хотя бы один обязательный день");
      return;
    }
    setMessage(undefined);
    const next = {
      mandatory: isOn
        ? rules.mandatory.filter((other) => other !== day)
        : [...rules.mandatory, day].sort((a, b) => a - b),
    };
    setRules(next);
    enqueue(next);
  }

  return (
    <>
      {message && (
        <div role="status" className={MESSAGE}>
          {message}
        </div>
      )}
      <div className="flex flex-wrap items-start gap-4 medium:gap-5">
        <Panel
          title="Дни обязательной явки"
          aside={
            <PanelAsideText>
              {rules.mandatory.map((day) => WEEKDAYS_SHORT[day]).join(", ")}
            </PanelAsideText>
          }
          className="flex-[1_1_420px]"
        >
          <div className="grid grid-cols-7 gap-1.5 p-4">
            {WEEKDAYS_SHORT.map((label, day) => {
              const isOn = rules.mandatory.includes(day);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() => toggle(day)}
                  className={`flex h-15 cursor-pointer flex-col items-center justify-center rounded-md border border-solid state-layer p-0 ${
                    isOn
                      ? "border-transparent bg-secondary-container text-on-secondary-container"
                      : "border-outline-variant bg-transparent text-on-surface-variant"
                  }`}
                >
                  <span className="text-title-medium">{label}</span>
                  <span className="text-label-small">
                    {isOn ? "обяз." : "—"}
                  </span>
                </button>
              );
            })}
          </div>
          <div
            className={`${ROW} px-4 pt-3 pb-3.5 text-body-medium text-pretty text-on-surface-variant`}
          >
            В эти дни пропуск КВ без причины засчитывается. В остальные дни
            приходить по желанию: причина не нужна, а явка в % и «без причины»
            считаются только по обязательным КВ. Изменения действуют только на
            новые КВ: уже созданные считаются как раньше.
          </div>
        </Panel>

        <Panel
          title={wars.length ? `КВ с ${shortDate(wars[0].date)}` : "КВ"}
          aside={
            <PanelAsideText>
              обязательных {mandatoryCount} из {wars.length}
            </PanelAsideText>
          }
          className="flex-[1_1_380px]"
        >
          <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-1.5 px-4 pb-4">
            {wars.map(({ date, mandatory: isOn }) => {
              return (
                <div
                  key={date}
                  className={`rounded-sm border px-2.5 py-1.5 ${
                    isOn
                      ? "border-transparent bg-surface-container-high"
                      : "border-dashed border-outline-variant text-on-surface-variant"
                  }`}
                >
                  <div className="font-mono text-label-medium">
                    {weekdayDate(date)}
                  </div>
                  <div
                    className={`text-body-small ${isOn ? "text-success" : ""}`}
                  >
                    {isOn ? "обязательная" : "по желанию"}
                  </div>
                </div>
              );
            })}
            {wars.length === 0 && (
              <div className="col-span-full text-body-medium text-on-surface-variant">
                КВ пока нет
              </div>
            )}
          </div>
          <Link href="/kv" className={PANEL_LINK}>
            Открыть активность на КВ
          </Link>
        </Panel>
      </div>
      <SaveState status={status} />
    </>
  );
}

const PERMISSIONS: { label: string; ranks: number }[] = [
  { label: "Состав, журнал, отряды, КВ и карты", ranks: CLAN_RANKS.length },
  { label: "Свой отряд", ranks: CLAN_RANKS.length },
  { label: "Заметки об игроках", ranks: 3 },
  { label: "Редактор отрядов", ranks: 3 },
  { label: "Рисование планов на картах", ranks: 3 },
  { label: "Отметка явки на КВ", ranks: 3 },
  { label: "Шаблоны и правила (эта панель)", ranks: 3 },
];

const SESSION_FACTS = [
  {
    key: "Вход",
    value:
      "Через аккаунт STALZONE (EXBO, OAuth 2.0). Пароль на сайт не попадает.",
  },
  { key: "Сессия", value: "Зашифрованная cookie на 30 дней" },
  {
    key: "Проверка звания",
    value:
      "Страницы используют данные трекера, а сохранение всегда проверяет звание через STALZONE API",
  },
  {
    key: "Если покинул клан",
    value: "Доступ закрывается при следующем запуске трекера, раз в 5 минут",
  },
  { key: "Сервер", value: `${REGION} · клан [MOZG] Zero Braincells` },
];

function AccessTab() {
  const columns = "grid-cols-[minmax(220px,1.8fr)_repeat(7,minmax(80px,1fr))]";
  return (
    <>
      <Panel
        title="Права по званиям"
        aside={
          <span className="text-body-small text-on-surface-variant">
            звание берётся из игры · только чтение
          </span>
        }
        className=""
      >
        <div className="overflow-x-auto">
          <div className="min-w-205">
            <div
              className={`grid h-12 items-center bg-surface-container text-label-medium text-on-surface-variant ${columns}`}
            >
              <span className="px-4">Право</span>
              {CLAN_RANKS.map(({ id, label }) => (
                <span
                  key={id}
                  className="flex items-center justify-center gap-1"
                >
                  <RankIcon rank={id} size={16} />
                  {label}
                </span>
              ))}
            </div>
            {PERMISSIONS.map(({ label, ranks }) => (
              <div
                key={label}
                className={`${ROW} grid min-h-12 items-center ${columns}`}
              >
                <span className="px-4 py-2 text-body-medium">{label}</span>
                {CLAN_RANKS.map(({ id }, i) => (
                  <span
                    key={id}
                    className={`grid place-items-center ${i < ranks ? "text-success" : "text-outline"}`}
                  >
                    <Icon path={i < ranks ? CHECK : REMOVE} size={20} />
                    <span className="sr-only">{i < ranks ? "да" : "нет"}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </Panel>
      <Panel title="Вход и сессии" className="">
        {SESSION_FACTS.map(({ key, value }) => (
          <div
            key={key}
            className={`${ROW} grid grid-cols-[minmax(120px,0.7fr)_minmax(0,1.3fr)] gap-3 px-4 py-3 text-body-medium`}
          >
            <span className="text-on-surface-variant">{key}</span>
            <span>{value}</span>
          </div>
        ))}
      </Panel>
    </>
  );
}
