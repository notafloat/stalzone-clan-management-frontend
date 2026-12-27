"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { askForMap } from "@/app/guest/actions";
import { button, TEXT_FIELD } from "@/components/ui/styles";
import { MAX_GUEST_NAME, type GuestState } from "@/lib/map3d/guests";

const TEXTS: Record<
  Exclude<GuestState, "admitted"> | "new",
  { title: string; text: string }
> = {
  new: {
    title: "Лобби 3D-карты",
    text: "Клан [MOZG] приглашает вас на 3D-карту Бердовки. Назовитесь, и хозяин лобби решит, впустить ли вас.",
  },
  waiting: {
    title: "Вы в комнате ожидания",
    text: "Хозяин лобби видит ваш запрос. Карта откроется здесь сама, как только вас впустят. Не закрывайте страницу или вернитесь по той же ссылке позже.",
  },
  refused: {
    title: "Запрос отклонён",
    text: "Если это ошибка, напишите тому, кто дал вам ссылку.",
  },
  closed: {
    title: "Доступ закрыт",
    text: "Если карта ещё нужна, напишите тому, кто дал вам ссылку.",
  },
  expired: {
    title: "Срок доступа вышел",
    text: "Можно попросить ещё раз.",
  },
  "link-closed": {
    title: "Ссылка не действует",
    text: "Её закрыли или удалили. Попросите новую у того, кто её дал.",
  },
};

const PROBLEMS = {
  "bad-name": `Имя — от 2 до ${MAX_GUEST_NAME} символов: буквы, цифры, пробел, точка, дефис и _.`,
  "no-link": "Ссылка больше не действует.",
  "too-many": "Сейчас ждёт слишком много людей. Попробуйте позже.",
  failed: "Не получилось отправить. Проверьте связь и попробуйте ещё раз.",
};

/** What somebody with a link sees until they are let in. */
export function GuestGate({
  token,
  lobby,
  state,
  name: knownName,
}: {
  token: string;
  /** Its name, if there is such a lobby. */
  lobby: string | null;
  state: GuestState | "new";
  name: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(knownName);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  if (state === "admitted") return null;
  const { title, text } = TEXTS[state];

  async function ask() {
    setIsBusy(true);
    setProblem(null);
    const answer = await askForMap(token, name).catch(() => "failed" as const);
    setIsBusy(false);
    if (answer === "asked") router.refresh();
    else setProblem(answer);
  }

  return (
    <div className="flex w-full max-w-110 flex-col gap-5">
      <div role="status">
        {lobby && (
          <p className="mb-1 text-label-large wrap-anywhere text-primary">
            Лобби «{lobby}»
          </p>
        )}
        <h1 className="text-headline-medium text-balance">{title}</h1>
        <p className="mt-2 text-body-large text-pretty text-on-surface-variant">
          {text}
        </p>
      </div>
      {(state === "new" || state === "expired") && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void ask();
          }}
        >
          <input
            aria-label="Ваше имя или ник"
            placeholder="Ваше имя или ник"
            autoComplete="nickname"
            value={name}
            maxLength={MAX_GUEST_NAME}
            aria-invalid={problem === "bad-name"}
            onChange={(event) => setName(event.target.value)}
            className={`${TEXT_FIELD} h-12 px-4`}
          />
          <button
            type="submit"
            disabled={isBusy || name.trim().length < 2}
            className={button("filled", "large")}
          >
            Войти в лобби
          </button>
        </form>
      )}
      {problem && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-body-medium text-on-error-container"
        >
          {PROBLEMS[problem]}
        </p>
      )}
    </div>
  );
}
