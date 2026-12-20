import Link from "next/link";
import { Suspense } from "react";
import { REGION } from "@/lib/members/members";
import { ClanBadge } from "./ClanBadge";
import { GlobalSearch } from "./GlobalSearch";
import { HeaderAccount } from "./HeaderAccount";
import { ThemeToggle } from "./ThemeToggle";

export function TopAppBar() {
  return (
    <header className="sticky top-0 z-30 flex h-16 app-bar items-center gap-1 bg-surface px-4 medium:gap-2 medium:px-6">
      <Link
        href="/clan"
        className="flex min-w-0 items-center gap-2.5 text-on-surface no-underline expanded:min-w-fit expanded:flex-1"
      >
        <ClanBadge className="medium:hidden" />
        <span className="truncate text-title-medium medium:text-title-large">
          Zero Braincells
        </span>
        {/* The site is for one clan, so there's no other server to choose. */}
        <span
          title="Игровой сервер клана"
          className="hidden flex-none rounded-sm border border-solid border-outline-variant px-1.5 font-mono text-label-medium text-on-surface-variant medium:block"
        >
          {REGION}
        </span>
      </Link>
      <div className="flex-1 expanded:hidden" />
      <GlobalSearch />
      <div className="flex flex-none items-center gap-1 medium:gap-2 expanded:flex-1 expanded:justify-end">
        <Suspense
          fallback={
            <>
              <ThemeToggle />
              <div className="size-10 rounded-full bg-surface-container-high" />
            </>
          }
        >
          <HeaderAccount />
        </Suspense>
      </div>
    </header>
  );
}
