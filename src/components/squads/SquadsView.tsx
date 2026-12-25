"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { saveLineup, type SaveLineupResult } from "@/app/squads/actions";
import { Icon } from "@/components/ui/Icon";
import { ADD, CHECK, UNDO } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { SegmentedButton } from "@/components/ui/SegmentedButton";
import { Snackbar } from "@/components/ui/Snackbar";
import { button, chip, INLINE_FIELD, TEXT_FIELD } from "@/components/ui/styles";
import {
  applyTemplate,
  MAX_SQUADS,
  newSquad,
  type Lineup,
} from "@/lib/squads/lineup";
import type { SquadTemplate } from "@/lib/settings/settings";
import { useIsMobile } from "@/lib/use-is-mobile";
import { useLeaveGuard } from "@/lib/use-leave-guard";
import { LineupDesktop, LineupMobile } from "./LineupView";
import { SquadEditor } from "./SquadEditor";
import type { SquadMember } from "./squad-member";

const HISTORY_LIMIT = 50;
const TOAST_MS = 2800;

const TOOL_BUTTON = button("outlined", "small");

const LEAVE_QUESTION =
  "В отрядах есть несохранённые изменения. Уйти со страницы без сохранения?";

const SAVE_ERRORS: Record<
  Exclude<SaveLineupResult["status"], "saved">,
  string
> = {
  conflict:
    "Состав уже изменил кто-то другой. Обновите страницу: ваши правки не сохранены",
  forbidden: "У вас нет доступа к редактору отрядов",
  invalid: "Не удалось сохранить: проверьте данные состава",
  unavailable: "База данных недоступна",
};

export function SquadsView({
  initialLineup,
  initialVersion,
  members,
  me,
  canEdit,
  canEditTags,
  templates,
}: {
  initialLineup: Lineup;
  initialVersion: number;
  members: SquadMember[];
  me: string;
  canEdit: boolean;
  canEditTags: boolean;
  templates: SquadTemplate[];
}) {
  const [lineup, setLineup] = useState(initialLineup);
  /** What the server has. Changes made while it saves stay unsaved. */
  const [savedLineup, setSavedLineup] = useState(initialLineup);
  const [version, setVersion] = useState(initialVersion);
  const [history, setHistory] = useState<Lineup[]>([]);
  const [view, setView] = useState<"lineup" | "editor">(
    canEdit ? "editor" : "lineup",
  );
  const [showGear, setShowGear] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isMobile = useIsMobile();
  const isDirty = lineup !== savedLineup;
  const isEditor = canEdit && view === "editor";

  const membersByName = useMemo(
    () => new Map(members.map((member) => [member.name, member])),
    [members],
  );
  const memberOf = useCallback(
    (name: string) => membersByName.get(name),
    [membersByName],
  );

  const showToast = useCallback((message: string) => {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const pushHistory = useCallback((point: Lineup) => {
    setHistory((past) => [...past, point].slice(-HISTORY_LIMIT));
  }, []);

  function commit(next: Lineup) {
    pushHistory(lineup);
    setLineup(next);
  }

  const undo = useCallback(() => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setLineup(previous);
    setHistory(history.slice(0, -1));
  }, [history]);

  useEffect(() => {
    if (!isEditor) return;
    function undoOnShortcut(event: KeyboardEvent) {
      // By the key's place, as with a Russian layout it types "я". With Shift it is redo.
      const isUndo =
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.code === "KeyZ";
      const target = event.target as HTMLElement;
      if (isUndo && !/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) {
        event.preventDefault();
        undo();
      }
    }
    window.addEventListener("keydown", undoOnShortcut);
    return () => window.removeEventListener("keydown", undoOnShortcut);
  }, [undo, isEditor]);

  useLeaveGuard(isDirty ? LEAVE_QUESTION : null);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function save() {
    const sent = lineup;
    startSaving(async () => {
      const result = await saveLineup(sent, version).catch(
        (): SaveLineupResult => ({ status: "unavailable" }),
      );
      if (result.status === "saved") {
        setVersion(result.version);
        setSavedLineup(sent);
        showToast("Состав сохранён · виден участникам");
      } else {
        showToast(SAVE_ERRORS[result.status]);
      }
    });
  }

  return (
    // The editor needs the room for its columns; the lineup matches the other pages' width.
    <div
      className={`mx-auto flex w-full flex-col gap-4 medium:gap-5 ${isEditor ? "" : "max-w-314"}`}
    >
      <PageHeader
        title={
          isEditor ? (
            <input
              value={lineup.event}
              // As wide as the text, as a field doesn't grow by itself.
              size={Math.max(lineup.event.length, 16)}
              maxLength={80}
              aria-label="Название сбора"
              onFocus={() => pushHistory(lineup)}
              onChange={(event) =>
                setLineup({ ...lineup, event: event.target.value })
              }
              className={`${INLINE_FIELD} -ml-2 max-w-full px-1.75`}
            />
          ) : (
            lineup.event
          )
        }
        supporting={canEdit ? undefined : "Только просмотр"}
      >
        {canEdit && (
          <SegmentedButton
            label="Вид"
            options={[
              { value: "lineup", label: "Состав" },
              { value: "editor", label: "Редактор" },
            ]}
            value={isEditor ? "editor" : "lineup"}
            onChange={setView}
          />
        )}
      </PageHeader>

      {isEditor ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={lineup.squads.length >= MAX_SQUADS}
              title={
                lineup.squads.length >= MAX_SQUADS
                  ? `Отрядов может быть не больше ${MAX_SQUADS}`
                  : undefined
              }
              onClick={() =>
                commit({
                  ...lineup,
                  squads: [...lineup.squads, newSquad(lineup.squads)],
                })
              }
              className={button("tonal", "small")}
            >
              <Icon path={ADD} size={18} />
              Отряд
            </button>
            <button
              type="button"
              disabled={history.length === 0}
              onClick={undo}
              className={TOOL_BUTTON}
            >
              <Icon path={UNDO} size={18} />
              Отменить
            </button>
            <button
              type="button"
              onClick={() => {
                commit({
                  ...lineup,
                  squads: lineup.squads.map((squad) => ({
                    ...squad,
                    players: [],
                  })),
                  absentReason: [],
                  absentNo: [],
                });
                showToast(
                  "Все игроки возвращены в состав · «Отменить» вернёт как было",
                );
              }}
              className={TOOL_BUTTON}
            >
              Очистить всё
            </button>
            <select
              value=""
              aria-label="Шаблон"
              onChange={(event) => {
                const template = templates.find(
                  ({ id }) => id === event.target.value,
                );
                if (!template) return;
                commit(applyTemplate(lineup, template));
                showToast(
                  `Шаблон «${template.name}» применён — игроки из отрядов с теми же названиями сохранены`,
                );
              }}
              className={`${TEXT_FIELD} h-8 max-w-full px-2`}
            >
              <option value="">Шаблон…</option>
              {templates.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            {members.some(({ gear }) => gear) && (
              <button
                type="button"
                aria-pressed={showGear}
                title="Лучшая броня и оружие под каждым ником"
                onClick={() => setShowGear(!showGear)}
                className={chip(showGear)}
              >
                {showGear && <Icon path={CHECK} size={18} className="-ml-1" />}
                Снаряжение
              </button>
            )}
            <div className="flex-1" />
            {isDirty && (
              <span className="text-body-medium text-warning">
                есть несохранённые изменения
              </span>
            )}
            <button
              type="button"
              disabled={!isDirty || isSaving}
              onClick={save}
              className={button("filled", "small")}
            >
              {isSaving ? "Сохранение…" : "Сохранить"}
            </button>
          </div>
          <SquadEditor
            lineup={lineup}
            members={members}
            memberOf={memberOf}
            me={me}
            isMobile={isMobile}
            showGear={showGear}
            canEditTags={canEditTags}
            onCommit={commit}
            onDraft={setLineup}
            onBeforeTyping={() => pushHistory(lineup)}
            onToast={showToast}
          />
        </>
      ) : isMobile ? (
        <LineupMobile lineup={lineup} me={me} memberOf={memberOf} />
      ) : (
        <LineupDesktop lineup={lineup} me={me} memberOf={memberOf} />
      )}

      {toast && <Snackbar>{toast}</Snackbar>}
    </div>
  );
}
