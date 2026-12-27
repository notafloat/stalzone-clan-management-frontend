"use client";

import { useState, type ReactNode } from "react";
import { button } from "./styles";
import { useModalDialog } from "./use-modal-dialog";

type Question = {
  text: string;
  /** On the button that agrees. */
  action: string;
  answer: (isAgreed: boolean) => void;
};

export type Ask = (text: string, action: string) => Promise<boolean>;

function ConfirmDialog({ text, action, answer }: Question) {
  return (
    <dialog
      {...useModalDialog(() => answer(false))}
      role="alertdialog"
      aria-label={text}
      className="m-auto w-[min(400px,calc(100vw-24px))] max-w-none rounded-lg border-0 bg-surface-container-high p-0 text-on-surface shadow-level3 transition duration-300 ease-emphasized-decelerate outline-none backdrop:bg-scrim/50 starting:scale-95 starting:opacity-0"
    >
      {/* Fills the dialog, so that only a click beside it lands on the dialog itself. */}
      <div className="flex flex-col gap-6 p-6">
        <p className="text-body-large text-pretty">{text}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => answer(false)}
            className={button("text")}
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={() => answer(true)}
            className={button("filled")}
          >
            {action}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Like `window.confirm`, which makes the browser leave the whole screen. Returns how to ask, and
 * the dialog to put on the page.
 */
export function useConfirm(): [ask: Ask, dialog: ReactNode] {
  const [question, setQuestion] = useState<Question | null>(null);
  const ask: Ask = (text, action) =>
    new Promise((resolve) => {
      setQuestion({
        text,
        action,
        answer(isAgreed) {
          setQuestion(null);
          resolve(isAgreed);
        },
      });
    });
  return [ask, question && <ConfirmDialog {...question} />];
}
