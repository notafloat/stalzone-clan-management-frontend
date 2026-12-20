import { Suspense, type ReactNode } from "react";
import {
  NavigationBar,
  NavigationRail,
  SectionTabs,
  VisitRecorder,
} from "./Navigation";
import { TopAppBar } from "./TopAppBar";

/**
 * What every page of the site stands in: a rail on its left or a bar at its bottom, by the M3
 * window class, and the top app bar over the content. With the bar, the section's pages are tabs
 * under the app bar.
 */
export function SiteShell({
  width = "max-w-330",
  isWorkspace,
  children,
}: {
  /** A `max-w-*` class for the content. */
  width?: string;
  /** For a page that fills the window under the bars: it only leaves a narrow gap. */
  isWorkspace?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col pb-[calc(64px+env(safe-area-inset-bottom))] medium:pb-0 medium:pl-20">
      <TopAppBar />
      <Suspense fallback={<div className="h-12.25 medium:hidden" />}>
        <SectionTabs />
      </Suspense>
      <main
        className={`mx-auto flex w-full flex-1 flex-col gap-4 px-4 ${
          isWorkspace
            ? "py-4"
            : "pt-5 pb-20 medium:gap-5 medium:px-6 medium:pt-6"
        } ${width}`}
      >
        {children}
      </main>
      <Suspense fallback={null}>
        <NavigationRail />
        <NavigationBar />
        <VisitRecorder />
      </Suspense>
    </div>
  );
}
