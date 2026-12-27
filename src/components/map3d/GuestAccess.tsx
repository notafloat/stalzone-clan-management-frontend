"use client";

import { useState } from "react";
import {
  createGuestLink,
  forgetGuest,
  letGuestIn,
  openGuestLink,
  removeGuestLink,
  turnGuestAway,
} from "@/app/maps/3d/guest-actions";
import { LocalTime } from "@/components/LocalTime";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { button, TEXT_FIELD } from "@/components/ui/styles";
import { useConfirm } from "@/components/ui/use-confirm";
import {
  GUEST_TERMS,
  MAX_LINK_NAME,
  MAX_OWN_LINKS,
  type GuestInfo,
  type GuestLink,
  type GuestState,
  type GuestTerm,
} from "@/lib/map3d/guests";
import type { useGuestLinks } from "./use-guest-links";

type Guests = ReturnType<typeof useGuestLinks>;

const HINT = "text-body-small text-pretty text-on-surface-variant";

/** Those who wait in the open lobbies. */
export const waitingIn = (links: GuestLink[] | null) =>
  (links ?? [])
    .filter(({ isOpen }) => isOpen)
    .flatMap(({ guests }) => guests)
    .filter(({ state }) => state === "waiting");

/** On the map itself, to let people in without leaving it. */
export function WaitingGuests({ links, problem, isBusy, change }: Guests) {
  const waiting = waitingIn(links);
  if (waiting.length === 0 && !problem) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-title-small">Ждут в лобби</h3>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {waiting.map((guest) => (
          <GuestRow
            key={guest.id}
            guest={guest}
            isBusy={isBusy}
            change={change}
          />
        ))}
      </ul>
      {problem && (
        <p role="alert" className="text-body-small text-error">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Lobbies, where people without an account come by a link and wait to be let onto the map. */
export function GuestAccess({
  links,
  problem,
  isBusy,
  change,
  managesAll,
  onEnter,
}: Guests & {
  /** The leader and colonels: they see the lobbies of all members. */
  managesAll: boolean;
  /** Where there is a map to go to. */
  onEnter?: (linkId: string) => void;
}) {
  const [name, setName] = useState("");
  const isFull = !managesAll && (links?.length ?? 0) >= MAX_OWN_LINKS;

  async function create() {
    if (await change(() => createGuestLink(name))) setName("");
  }

  return (
    <div className="flex flex-col gap-5">
      <p className={HINT}>
        В лобби приходят по ссылке, без входа на сайт. Гость ждёт, пока вы не
        решите, и до этого карту не видит. Потом он попадает к тем, кто уже в
        лобби, соклановцы тоже могут зайти. Планы, записи, отряды и комната
        клана гостям закрыты. Название лобби видят все, у кого есть ссылка.
      </p>
      <p className={HINT}>
        {managesAll
          ? "Лобби может создать любой участник клана. Вы видите все и можете управлять каждым."
          : "Здесь только ваши лобби: в них решаете вы. Их видят также лидер и полковники."}
      </p>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <input
          aria-label="Название лобби"
          placeholder="Название лобби"
          value={name}
          maxLength={MAX_LINK_NAME}
          onChange={(event) => setName(event.target.value)}
          className={`${TEXT_FIELD} h-10 min-w-0 flex-1 px-3`}
        />
        <button
          type="submit"
          disabled={isBusy || isFull || !name.trim()}
          className={button("filled")}
        >
          Создать
        </button>
      </form>
      {isFull && (
        <p className={HINT}>
          Больше {MAX_OWN_LINKS} лобби сразу создать нельзя. Удалите ненужное.
        </p>
      )}
      {problem && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-3 py-2 text-body-medium text-on-error-container"
        >
          {problem}
        </p>
      )}
      {links === null && <p className={HINT}>Загружаю лобби…</p>}
      {links?.length === 0 && <p className={HINT}>Лобби пока нет.</p>}
      {links?.map((link) => (
        <LinkCard
          key={link.id}
          link={link}
          isBusy={isBusy}
          change={change}
          onEnter={onEnter}
        />
      ))}
    </div>
  );
}

const ORDER: GuestState[] = [
  "waiting",
  "admitted",
  "expired",
  "closed",
  "refused",
];

function LinkCard({
  link,
  isBusy,
  change,
  onEnter,
}: { link: GuestLink; onEnter?: (linkId: string) => void } & Pick<
  Guests,
  "isBusy" | "change"
>) {
  const { id, name, url, isOpen, createdBy, createdAt } = link;
  const [isCopied, setIsCopied] = useState(false);
  const [ask, confirmDialog] = useConfirm();
  const guests = link.guests.toSorted(
    (a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state),
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // The address is there to be selected by hand.
    }
  }

  async function remove() {
    const text = `Удалить лобби «${name}»? Ссылка перестанет работать, и все, кто пришёл по ней, потеряют доступ. Вернуть это нельзя.`;
    if (await ask(text, "Удалить")) await change(() => removeGuestLink(id));
  }

  return (
    <section
      aria-label={`Лобби «${name}»`}
      className="flex flex-col gap-3 rounded-md bg-surface-container-high p-4"
    >
      {confirmDialog}
      <div>
        <h3 className="text-title-medium wrap-anywhere">{name}</h3>
        <p className={HINT}>
          {isOpen ? "Открыто" : "Закрыто: никто из гостей не войдёт"} ·{" "}
          {createdBy}, <LocalTime value={createdAt} format="dayMonthTime" />
        </p>
      </div>
      <div className="flex gap-2">
        <input
          readOnly
          aria-label="Адрес ссылки"
          value={url}
          onFocus={(event) => event.target.select()}
          className={`${TEXT_FIELD} h-8 min-w-0 flex-1 px-2 font-mono`}
        />
        <button
          type="button"
          disabled={!isOpen}
          onClick={copy}
          className={button("tonal", "small")}
        >
          {isCopied ? "Скопировано" : "Копировать"}
        </button>
      </div>
      {guests.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {guests.map((guest) => (
            <GuestRow
              key={guest.id}
              guest={guest}
              isBusy={isBusy}
              change={change}
            />
          ))}
        </ul>
      ) : (
        <p className={HINT}>Сюда ещё никто не приходил.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {onEnter && isOpen && (
          <button
            type="button"
            onClick={() => onEnter(id)}
            className={button("tonal", "small")}
          >
            Зайти
          </button>
        )}
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void change(() => openGuestLink(id, !isOpen))}
          className={button("outlined", "small")}
        >
          {isOpen ? "Закрыть лобби" : "Открыть лобби"}
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={remove}
          className={button("danger", "small")}
        >
          Удалить
        </button>
      </div>
    </section>
  );
}

function StateText({ guest }: { guest: GuestInfo }) {
  const { state, expiresAt, requestedAt, decidedBy } = guest;
  if (state === "waiting") {
    return (
      <>
        Просит доступ с <LocalTime value={requestedAt} format="dayMonthTime" />
      </>
    );
  }
  if (state === "admitted" && !expiresAt) return `Навсегда · ${decidedBy}`;
  if (state === "admitted" || state === "expired") {
    return (
      <>
        {state === "admitted" ? "Доступ до " : "Срок вышел "}
        <LocalTime value={expiresAt} format="dayMonthTime" /> · {decidedBy}
      </>
    );
  }
  return `${state === "closed" ? "Доступ закрыт" : "Отклонён"} · ${decidedBy}`;
}

function GuestRow({
  guest,
  isBusy,
  change,
}: { guest: GuestInfo } & Pick<Guests, "isBusy" | "change">) {
  const { id, name, state } = guest;
  const [term, setTerm] = useState<GuestTerm>("3h");
  const isIn = state === "admitted";
  const isWaiting = state === "waiting";

  return (
    <li className="flex flex-col gap-2 border-t border-outline-variant pt-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-body-large wrap-anywhere">{name}</div>
          <div
            className={`text-body-small ${isWaiting ? "text-primary" : "text-on-surface-variant"}`}
          >
            <StateText guest={guest} />
          </div>
        </div>
        {!isIn && !isWaiting && (
          <RemoveButton
            label={`Убрать из списка: ${name}`}
            disabled={isBusy}
            onClick={() => void change(() => forgetGuest(id))}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <select
          aria-label={`Срок доступа: ${name}`}
          value={term}
          onChange={(event) => setTerm(event.target.value as GuestTerm)}
          className={`${TEXT_FIELD} h-8 px-2`}
        >
          {GUEST_TERMS.map(({ id: value, label }) => (
            <option key={value} value={value} className="bg-surface-container">
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void change(() => letGuestIn(id, term))}
          className={button(isWaiting ? "filled" : "tonal", "small")}
        >
          {isIn ? "Изменить срок" : "Впустить"}
        </button>
        {(isIn || isWaiting) && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void change(() => turnGuestAway(id))}
            className={button("danger", "small")}
          >
            {isIn ? "Закрыть доступ" : "Отклонить"}
          </button>
        )}
      </div>
    </li>
  );
}
