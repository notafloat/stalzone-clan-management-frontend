import { useSyncExternalStore } from "react";

let hasAccess = false;
const listeners = new Set<() => void>();

/**
 * Every page learns what the player may do only after it has opened. What the last one knew is kept,
 * so that the settings don't blink in the navigation each time.
 */
export function rememberSettingsAccess(value: boolean) {
  if (value === hasAccess) return;
  hasAccess = value;
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** Only for what is shown: the server checks the access itself. */
export const useSettingsAccess = () =>
  useSyncExternalStore(
    subscribe,
    () => hasAccess,
    () => false,
  );
