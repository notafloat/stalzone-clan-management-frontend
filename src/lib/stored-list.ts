import { useSyncExternalStore } from "react";

/**
 * A list kept in this browser, the same in all its tabs. `parse` turns whatever was stored into a
 * valid list. Empty on the server.
 */
export function createStoredList<T>(
  storageKey: string,
  parse: (value: unknown[]) => T[],
) {
  const none: T[] = [];
  const listeners = new Set<() => void>();
  /** Used as it is when storage is blocked, as in some private windows. */
  let saved: string | null = null;
  let list = none;

  function read(text: string | null) {
    try {
      const value: unknown = JSON.parse(text ?? "[]");
      return Array.isArray(value) ? parse(value) : none;
    } catch {
      return none;
    }
  }

  /** The same array until something changes, as React asks for. */
  function get() {
    let text = saved;
    try {
      text = localStorage.getItem(storageKey);
    } catch {}
    if (text !== saved) {
      saved = text;
      list = read(text);
    }
    return list;
  }

  function save(next: T[]) {
    list = next;
    saved = JSON.stringify(next);
    try {
      localStorage.setItem(storageKey, saved);
    } catch {}
    for (const listener of listeners) listener();
  }

  function subscribe(onChange: () => void) {
    function followOtherTab({ key }: StorageEvent) {
      if (key === storageKey) onChange();
    }
    listeners.add(onChange);
    window.addEventListener("storage", followOtherTab);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener("storage", followOtherTab);
    };
  }

  return {
    get,
    save,
    useList: () => useSyncExternalStore(subscribe, get, () => none),
  };
}
