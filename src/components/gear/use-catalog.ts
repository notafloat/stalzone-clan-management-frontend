import { useEffect, useState } from "react";
import type { CatalogItem } from "@/lib/gear/gear";

let catalog: Promise<CatalogItem[]> | undefined;

/** Every item a player can have. Loaded once, when something first needs it. */
export function loadCatalog() {
  catalog ??= fetch("/api/gear/items")
    .then(async (response) => {
      if (!response.ok) throw new Error(`Items: ${response.status}`);
      return ((await response.json()) as { items: CatalogItem[] }).items;
    })
    .catch((error) => {
      catalog = undefined;
      throw error;
    });
  return catalog;
}

/** Null until loaded. */
export function useCatalog() {
  const [items, setItems] = useState<CatalogItem[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let isWanted = true;
    loadCatalog().then(
      (loaded) => isWanted && setItems(loaded),
      () => isWanted && setHasFailed(true),
    );
    return () => {
      isWanted = false;
    };
  }, []);

  return { items, hasFailed };
}
