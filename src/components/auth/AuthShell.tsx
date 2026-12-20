import Image from "next/image";
import type { ReactNode } from "react";
import { ClanBadge } from "@/components/layout/ClanBadge";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main>
      <div className="flex min-h-dvh flex-wrap bg-surface">
        <div
          className="relative min-h-57.5 flex-1 overflow-hidden bg-surface-container-lowest"
          style={{ flexBasis: 520 }}
        >
          <Image
            src="/malaya-berdovka.webp"
            alt=""
            fill
            sizes="100vw"
            className="block object-cover"
          />
        </div>
        <div
          className="flex min-w-0 flex-col justify-between gap-8 px-[clamp(20px,5vw,64px)] py-[clamp(22px,5vw,56px)]"
          style={{ flex: "1 1 420px" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ClanBadge />
              <span className="text-title-medium">Zero Braincells</span>
            </div>
            <span className="text-body-medium text-on-surface-variant">
              Наёмники
            </span>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
