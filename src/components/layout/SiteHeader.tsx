import { Suspense } from "react";
import { AppHeader } from "./AppHeader";
import { BottomNav, SectionTabs } from "./HeaderNav";
import { HeaderAccount } from "./HeaderAccount";

export function SiteHeader() {
  return (
    <>
      <AppHeader>
        <Suspense fallback={null}>
          <HeaderAccount />
        </Suspense>
      </AppHeader>
      <Suspense
        fallback={
          <div className="h-10 border-b border-solid border-line-227 bg-surface" />
        }
      >
        <SectionTabs />
      </Suspense>
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </>
  );
}
