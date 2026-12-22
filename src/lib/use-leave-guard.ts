import { useEffect } from "react";

/** The question of the page with unsaved changes, while it has them. */
let question: string | null = null;

/**
 * Whether the site may go to `href`, asking first if the page has unsaved changes. For code that
 * navigates; the page checks links itself.
 */
export function confirmLeaving(href: string) {
  if (question === null) return true;
  const url = new URL(href, window.location.href);
  // Another site unloads this one, and the browser asks then.
  const isElsewhere =
    url.origin === window.location.origin &&
    url.pathname !== window.location.pathname;
  return !isElsewhere || window.confirm(question);
}

/**
 * While `ask` is set, asks before the page is left: on a reload or a closed tab (the browser's own
 * question), on a link within the site and on code that checks `confirmLeaving`. The browser's
 * Back button isn't covered.
 */
export function useLeaveGuard(ask: string | null) {
  useEffect(() => {
    if (ask === null) return;
    question = ask;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    // A link within the site changes the page without unloading it, which `beforeunload` misses.
    function confirmLink(event: MouseEvent) {
      const isNewTab =
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey;
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        isNewTab ||
        !(link instanceof HTMLAnchorElement) ||
        link.target === "_blank" ||
        link.hasAttribute("download")
      ) {
        return;
      }
      if (!confirmLeaving(link.href)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    document.addEventListener("click", confirmLink, true);
    return () => {
      question = null;
      window.removeEventListener("beforeunload", warnBeforeUnload);
      document.removeEventListener("click", confirmLink, true);
    };
  }, [ask]);
}
