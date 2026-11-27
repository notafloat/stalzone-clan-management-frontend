import { useSyncExternalStore } from "react";

/** Chrome's event for offering to install the site; not in TypeScript's DOM types yet. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let pending: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

// Listening as soon as this loads: the browser fires the event once, early, and not again.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    pending = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    pending = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isAppleMobile = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export type InstallOption = "prompt" | "apple" | null;

/**
 * How the site can be installed here: Chrome and Edge can show their own dialog, iPhones
 * and iPads only through Safari's Share menu, and an installed copy needs nothing.
 */
export const useInstallOption = () =>
  useSyncExternalStore<InstallOption>(
    subscribe,
    () =>
      isStandalone()
        ? null
        : pending
          ? "prompt"
          : isAppleMobile()
            ? "apple"
            : null,
    () => null,
  );

export async function showInstallPrompt() {
  const event = pending;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  pending = null;
  notify();
  return outcome === "accepted";
}
