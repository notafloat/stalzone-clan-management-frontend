import { useSyncExternalStore } from "react";

/** What only stands for a moment, such as an open player's sheet, isn't brought back. */
const PASSING_PARAMS = ["player"];

/** Kept for the tab, so that reloading a page still finds the way back. */
const STORAGE_KEY = "last-visit";

type Visits = {
  /** Each list's last address with its query, by the list's own address. */
  lists: Record<string, string>;
  /** Each section's last page, by its label. */
  sections: Record<string, string>;
};

function load(): Visits {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved?.lists && saved?.sections) return saved;
  } catch {
    // On the server, or with the storage turned off.
  }
  return { lists: {}, sections: {} };
}

const visits = load();
const listeners = new Set<() => void>();

/**
 * Called on every visit. A list is then reopened as it was left, with its filters and sorting,
 * and a section on the page last open in it.
 */
export function rememberVisit({
  section,
  page,
  pathname,
  search,
}: {
  section: string;
  page: string;
  pathname: string;
  search: string;
}) {
  visits.sections[section] = page;
  if (pathname === page) {
    const params = new URLSearchParams(search);
    for (const name of PASSING_PARAMS) params.delete(name);
    visits.lists[page] = params.size > 0 ? `${page}?${params}` : page;
  }
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(visits));
  } catch {
    // Then it's only remembered until a reload.
  }
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** The list at this address as it was last left. The server and the first render have it bare. */
export const useListHref = (href: string) =>
  useSyncExternalStore(
    subscribe,
    () => visits.lists[href] ?? href,
    () => href,
  );

/** The page of a section that was open last, or its first one. */
export const useSectionPage = (section: string, first: string) =>
  useSyncExternalStore(
    subscribe,
    () => visits.sections[section] ?? first,
    () => first,
  );
