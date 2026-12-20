import { button } from "@/components/ui/styles";

const LOGIN_STEPS = [
  "Вход на сайте EXBO и разрешение читать список персонажей",
  "Выбор персонажа — проверяем, что он состоит в клане [MOZG]",
  "Сайт запоминает вход на 30 дней",
];

export function LoginForm({ errorMessage }: { errorMessage?: string }) {
  return (
    <>
      {errorMessage && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-body-medium text-pretty text-on-error-container"
        >
          {errorMessage}
        </p>
      )}
      {/* A plain link: next/link would prefetch this route, setting its cookies before any click. */}
      <a href="/api/auth/login" className={button("filled", "large")}>
        Войти через EXBO
      </a>
      <ol className="flex flex-col gap-2.5 border-t border-outline-variant pt-5">
        {LOGIN_STEPS.map((step, index) => (
          <li
            key={step}
            className="grid grid-cols-[28px_minmax(0,1fr)] gap-2 text-body-medium text-on-surface-variant"
          >
            <span className="pt-px font-mono text-body-small text-on-surface-variant">
              {String(index + 1).padStart(2, "0")}
            </span>
            {step}
          </li>
        ))}
      </ol>
      <div className="font-mono text-body-small text-on-surface-variant">
        STALZONE API · OAuth 2.0 · eapi.stalzone.com
      </div>
    </>
  );
}
