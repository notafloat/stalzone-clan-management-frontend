import { useSyncExternalStore } from "react";
import {
  COLOR_SCHEME_STORAGE_KEY,
  COLOR_SCHEME_STYLE_ID,
  DEFAULT_SEED,
  THEME_STORAGE_KEY,
  type ColorScheme,
  type Theme,
} from "./theme";

/** What a phone paints around the page. */
function updateBrowserColor() {
  const surface = getComputedStyle(document.documentElement)
    .getPropertyValue("--md-sys-color-surface")
    .trim();
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", surface);
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  updateBrowserColor();
}

/** Null for the site's own colours. */
function applyColorScheme(scheme: ColorScheme | null) {
  let style = document.getElementById(COLOR_SCHEME_STYLE_ID);
  if (scheme) {
    if (!style) {
      style = document.createElement("style");
      style.id = COLOR_SCHEME_STYLE_ID;
      document.head.append(style);
    }
    style.textContent = scheme.css;
    document.documentElement.dataset.seed = scheme.seed;
  } else {
    style?.remove();
    delete document.documentElement.dataset.seed;
  }
  updateBrowserColor();
}

/** Private windows can block storage: a choice then applies until the page closes. */
function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
}

export function chooseTheme(theme: Theme) {
  applyTheme(theme);
  store(THEME_STORAGE_KEY, theme);
}

/** Loads what makes the colours. Also ahead of time, so that the first choice doesn't wait. */
export const loadColorSchemes = () => import("./color-scheme");

/** Makes the site's colours from this one, such as "#3f6bff". Fails if the code can't be loaded. */
export async function chooseSeed(seed: string) {
  const scheme =
    seed === DEFAULT_SEED
      ? null
      : (await loadColorSchemes()).createColorScheme(seed);
  applyColorScheme(scheme);
  store(COLOR_SCHEME_STORAGE_KEY, scheme && JSON.stringify(scheme));
}

function followOtherTab({ key, newValue }: StorageEvent) {
  if (key === THEME_STORAGE_KEY) {
    if (newValue === "light" || newValue === "dark") applyTheme(newValue);
  } else if (key === COLOR_SCHEME_STORAGE_KEY) {
    applyColorScheme(newValue ? (JSON.parse(newValue) as ColorScheme) : null);
  }
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributeFilter: ["data-theme", "data-seed"],
  });
  window.addEventListener("storage", followOtherTab);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", followOtherTab);
  };
}

/** Null on the server, which can't know the theme, so hydration matches. */
export const useTheme = () =>
  useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme as Theme) ?? null,
    () => null,
  );

/** The colour that the site's colours are made from. */
export const useSeed = () =>
  useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.seed ?? DEFAULT_SEED,
    () => DEFAULT_SEED,
  );
