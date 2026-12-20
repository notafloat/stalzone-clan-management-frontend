"use client";

import { useEffect } from "react";
import { StatusPage } from "@/components/StatusPage";
import { button } from "@/components/ui/styles";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage
      title="Не удалось загрузить страницу"
      message="Возможно, STALZONE API сейчас недоступен. Попробуйте ещё раз через минуту."
    >
      <button
        type="button"
        onClick={reset}
        className={button("filled", "large")}
      >
        Попробовать ещё раз
      </button>
    </StatusPage>
  );
}
