import { useSyncExternalStore } from "react";

let isOfficer = false;
const listeners = new Set<() => void>();

/**
 * Every page learns the player's rank only after it has opened. What the last one knew is kept,
 * so that the settings don't blink in the navigation each time.
 */
export function rememberOfficer(value: boolean) {
  if (value === isOfficer) return;
  isOfficer = value;
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** Only for what is shown: the server checks the rank itself. */
export const useIsOfficer = () =>
  useSyncExternalStore(
    subscribe,
    () => isOfficer,
    () => false,
  );
