"use client";

import { useState } from "react";
import { updateAccess } from "@/app/admin/actions";
import { Panel, PanelAsideText } from "@/components/clan/Panel";
import { LocalTime } from "@/components/LocalTime";
import { RankAvatar } from "@/components/members/RankBadge";
import { FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { CHEVRON_RIGHT } from "@/components/ui/icons";
import { SaveState } from "@/components/ui/SaveState";
import { SearchField } from "@/components/ui/SearchField";
import { button } from "@/components/ui/styles";
import {
  ALL_PERMISSIONS,
  combineAccessChanges,
  hasFullAccess,
  PERMISSIONS,
  type Permission,
  type PlayerAccess,
} from "@/lib/members/access";
import { RANK_BY_ID, REGION } from "@/lib/members/members";
import { useSaveQueue } from "@/lib/use-save-queue";

const ROW = "border-t border-solid border-outline-variant/50";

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
    value:
      "Вход закрывается при следующем запуске трекера, раз в 5 минут. Открытые функции не вернутся, даже если игрока примут снова",
  },
  { key: "Сервер", value: `${REGION} · клан [MOZG] Zero Braincells` },
];

const rankOrder = ({ rank }: PlayerAccess) =>
  RANK_BY_ID[rank]?.order ?? Infinity;

/** What each member may do. Only ever rendered for the leader and colonels. */
export function AccessTab({
  initial,
  me,
}: {
  initial: PlayerAccess[];
  /** Whose name the changes are saved under. */
  me: string;
}) {
  const [players, setPlayers] = useState(() =>
    // Those of the same rank stay in the order of their names.
    initial.toSorted((a, b) => rankOrder(a) - rankOrder(b)),
  );
  const [query, setQuery] = useState("");
  const [openedOnly, setOpenedOnly] = useState(false);
  const [openUuid, setOpenUuid] = useState<string | null>(null);
  const { enqueue, status } = useSaveQueue(updateAccess, combineAccessChanges);

  const search = query.trim().toLowerCase();
  const openedCount = players.filter(isOpened).length;
  const shown = players.filter(
    (player) =>
      player.name.toLowerCase().includes(search) &&
      // Someone who just lost everything stays while their row is open.
      (!openedOnly || isOpened(player) || player.uuid === openUuid),
  );

  function change(
    uuid: string,
    permissions: readonly Permission[],
    to: boolean,
  ) {
    const at = new Date();
    setPlayers((current) =>
      current.map((player) => {
        if (player.uuid !== uuid) return player;
        const has = (id: Permission) =>
          player.grants.some(({ permission }) => permission === id);
        return {
          ...player,
          grants: to
            ? [
                ...player.grants,
                ...permissions
                  .filter((id) => !has(id))
                  .map((permission) => ({ permission, by: me, at })),
              ]
            : player.grants.filter(
                ({ permission }) => !permissions.includes(permission),
              ),
        };
      }),
    );
    enqueue({ [uuid]: Object.fromEntries(permissions.map((id) => [id, to])) });
  }

  return (
    <div className="flex flex-wrap items-start gap-4 medium:gap-5">
      <Panel
        title="Доступ игроков"
        aside={<PanelAsideText>{players.length}</PanelAsideText>}
        className="flex-[999_1_520px]"
      >
        <p className="px-4 pb-3 text-body-medium text-pretty text-on-surface-variant">
          У лидера и полковников полный доступ, и только они открывают функции
          другим. Остальные смотрят сайт и меняют только своё снаряжение, пока
          им не открыли больше.
        </p>
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
          <SearchField
            label="Поиск по нику"
            value={query}
            onChange={setQuery}
          />
          <FilterChip
            isSelected={openedOnly}
            count={openedCount}
            onClick={() => setOpenedOnly(!openedOnly)}
          >
            С открытыми функциями
          </FilterChip>
        </div>
        {shown.map((player) => (
          <PlayerRow
            key={player.uuid}
            player={player}
            isOpen={player.uuid === openUuid}
            onToggle={() =>
              setOpenUuid(player.uuid === openUuid ? null : player.uuid)
            }
            onChange={(permissions, to) => change(player.uuid, permissions, to)}
          />
        ))}
        {shown.length === 0 && (
          <div
            className={`${ROW} px-4 py-5 text-body-medium text-on-surface-variant`}
          >
            {search ? "Никого не нашли" : "Функции пока никому не открыты"}
          </div>
        )}
      </Panel>
      <Panel title="Вход и сессии" className="flex-[1_1_320px]">
        <dl>
          {SESSION_FACTS.map(({ key, value }) => (
            <div key={key} className={`${ROW} px-4 py-3`}>
              <dt className="text-body-small text-on-surface-variant">{key}</dt>
              <dd className="text-body-medium text-pretty">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <SaveState status={status} />
    </div>
  );
}

/** Of those who don't have full access anyway. */
const isOpened = ({ rank, grants }: PlayerAccess) =>
  !hasFullAccess(rank) && grants.length > 0;

function summary({ grants }: PlayerAccess) {
  if (grants.length === 0) return "Только просмотр";
  if (grants.length === PERMISSIONS.length) return "Все функции";
  return PERMISSIONS.filter(({ id }) =>
    grants.some(({ permission }) => permission === id),
  )
    .map(({ label }) => label)
    .join(", ");
}

function PlayerRow({
  player,
  isOpen,
  onToggle,
  onChange,
}: {
  player: PlayerAccess;
  isOpen: boolean;
  onToggle: () => void;
  onChange: (permissions: readonly Permission[], to: boolean) => void;
}) {
  const { uuid, name, rank, grants } = player;
  const isFull = hasFullAccess(rank);
  const panelId = `access-${uuid}`;
  const latest = grants.at(-1);

  const heading = (
    <>
      <RankAvatar rank={rank} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-large">{name}</span>
        <span className="block text-body-medium text-on-surface-variant">
          {RANK_BY_ID[rank]?.label ?? rank} ·{" "}
          <span className={isFull || grants.length > 0 ? "text-success" : ""}>
            {isFull ? "Полный доступ" : summary(player)}
          </span>
        </span>
      </span>
    </>
  );
  const layout = `${ROW} flex min-h-16 w-full items-center gap-4 px-4 py-2 text-left`;
  if (isFull) {
    return (
      <div data-access={name} className={layout}>
        {heading}
      </div>
    );
  }

  return (
    <div data-access={name} className={isOpen ? "bg-surface-container" : ""}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={onToggle}
        className={`${layout} cursor-pointer border-x-0 border-b-0 bg-transparent state-layer text-on-surface -outline-offset-3`}
      >
        {heading}
        <Icon
          path={CHEVRON_RIGHT}
          className={`flex-none text-on-surface-variant transition-transform motion-reduce:transition-none ${isOpen ? "-rotate-90" : "rotate-90"}`}
        />
      </button>
      {isOpen && (
        <div id={panelId} className="px-4 pt-1 pb-4">
          <div className="grid gap-x-4 medium:grid-cols-2">
            {PERMISSIONS.map(({ id, label, hint }) => (
              <label
                key={id}
                className="flex cursor-pointer items-start gap-3 rounded-sm state-layer px-2 py-2.5"
              >
                <input
                  type="checkbox"
                  checked={grants.some(({ permission }) => permission === id)}
                  onChange={(event) => onChange([id], event.target.checked)}
                  className="mt-0.5 flex-none"
                />
                <span className="min-w-0">
                  <span className="block text-label-large">{label}</span>
                  <span className="block text-body-small text-pretty text-on-surface-variant">
                    {hint}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 px-2">
            <button
              type="button"
              disabled={grants.length === PERMISSIONS.length}
              onClick={() => onChange(ALL_PERMISSIONS, true)}
              className={button("tonal", "small")}
            >
              Открыть всё
            </button>
            <button
              type="button"
              disabled={grants.length === 0}
              onClick={() => onChange(ALL_PERMISSIONS, false)}
              className={button("outlined", "small")}
            >
              Закрыть всё
            </button>
            {latest && (
              <span className="text-body-small text-on-surface-variant">
                Последнее открытие: {latest.by},{" "}
                <span className="font-mono">
                  <LocalTime value={latest.at} format="dateTime" />
                </span>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
