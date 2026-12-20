import { Suspense } from "react";
import {
  AccountPanel,
  type LoginSearchParams,
} from "@/components/auth/AccountPanel";
import { AuthShell } from "@/components/auth/AuthShell";

export default function LoginPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <AuthShell>
      <div className="flex w-full max-w-110 flex-col gap-5.5">
        <div>
          <h1 className="text-headline-medium text-balance">
            Вход для участников [MOZG]
          </h1>
          <p className="mt-3 text-body-large text-pretty text-on-surface-variant">
            Вход через аккаунт STALZONE: пароль вводится на сайте EXBO, сюда он
            не попадает.
          </p>
        </div>
        <Suspense fallback={<p>Загрузка…</p>}>
          <AccountPanel searchParams={searchParams} />
        </Suspense>
      </div>
    </AuthShell>
  );
}
