import { useSyncExternalStore } from "react";
import { parsePlaced, type Placed } from "@/lib/map3d/field";
import {
  DEFAULT_SETTINGS,
  parseSettings,
  type MapSettings,
} from "@/lib/map3d/settings";
import { createStoredList } from "@/lib/stored-list";
import type { Hud } from "./engine";

/** What a player put up while alone on the map. It stays in this browser. */
export const ownPlaced = createStoredList<Placed>("map3d-placed", (values) =>
  values.flatMap((value) => {
    const placed = parsePlaced(value);
    return placed ? [{ ...placed, by: "" }] : [];
  }),
);

/** Phones start with the light version: the full one may not fit in their memory. */
const defaultSettings = (): MapSettings => ({
  ...DEFAULT_SETTINGS,
  quality: matchMedia("(pointer: coarse)").matches ? "light" : "full",
});

const settings = createStoredList<MapSettings>("map3d-settings", ([value]) => [
  parseSettings(value, defaultSettings()),
]);

let defaults: MapSettings | undefined;

export const readMapSettings = () =>
  settings.get()[0] ?? (defaults ??= defaultSettings());

const never = () => () => {};

/** Null on the server, which doesn't know the device. */
export function useMapSettings() {
  settings.useList();
  const isInBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return isInBrowser ? readMapSettings() : null;
}

export const saveMapSettings = (change: Partial<MapSettings>) =>
  settings.save([{ ...readMapSettings(), ...change }]);

/** Numbers that change all the time, so that only what shows them is drawn again. */
export function createHudStore() {
  let hud: Hud | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => hud,
    set(next: Hud) {
      hud = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type HudStore = ReturnType<typeof createHudStore>;

export const useHud = (store: HudStore) =>
  useSyncExternalStore(store.subscribe, store.get, () => null);
