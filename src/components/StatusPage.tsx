import type { ReactNode } from "react";

export function StatusPage({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-110 flex-col justify-center gap-6 px-4">
      <div>
        <h1 className="text-headline-medium text-balance">{title}</h1>
        <p className="mt-3 text-body-large text-on-surface-variant">
          {message}
        </p>
      </div>
      {children}
    </main>
  );
}
