"use client";

import { useRouter } from "next/navigation";
import {
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { GearIcon } from "@/components/gear/GearIcon";
import { RankIcon } from "@/components/members/RankBadge";
import { Icon } from "@/components/ui/Icon";
import { CLOSE, SEARCH } from "@/components/ui/icons";
import { ICON_BUTTON } from "@/components/ui/styles";
import { useModalDialog } from "@/components/ui/use-modal-dialog";
import { auctionCategoryLabel, type AuctionItem } from "@/lib/auction/auction";
import {
  foldWords,
  indexItems,
  loadCatalog,
  searchItems,
} from "@/lib/auction/search";
import { foldText } from "@/lib/fold";
import { playerPath, RANK_BY_ID } from "@/lib/members/members";
import type { ClanRank } from "@/lib/stalzone/types";
import { confirmLeaving } from "@/lib/use-leave-guard";
import { DESTINATIONS } from "./destinations";
import { useSettingsAccess } from "./settings-access";

const MAX_ITEMS = 12;
const PLACEHOLDER = "Игроки, предметы, разделы";

type Player = { name: string; rank: ClanRank };
type Result = {
  href: string;
  label: string;
  supporting: string;
  icon: ReactNode;
};
type Group = { title: string; results: Result[] };

async function loadPlayers() {
  const response = await fetch("/api/members");
  if (!response.ok) throw new Error(`Members: ${response.status}`);
  return ((await response.json()) as { members: Player[] }).members;
}

/** Finds anything on the site from any page, also with Ctrl+K. */
export function GlobalSearch() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    function openOnShortcut(event: globalThis.KeyboardEvent) {
      // The key and not its letter, so that it works in the Russian layout.
      if (event.code !== "KeyK" || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      setIsOpen(true);
    }
    window.addEventListener("keydown", openOnShortcut);
    return () => window.removeEventListener("keydown", openOnShortcut);
  }, []);

  return (
    <>
      <button
        type="button"
        aria-label="Поиск по сайту"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className="flex size-10 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent state-layer text-on-surface-variant expanded:h-12 expanded:w-[min(38vw,440px)] expanded:justify-start expanded:gap-3 expanded:bg-surface-container-high expanded:px-4"
      >
        <Icon path={SEARCH} />
        <span className="flex-1 truncate text-left text-body-large max-expanded:hidden">
          {PLACEHOLDER}
        </span>
        <kbd className="font-mono text-label-medium max-large:hidden">
          Ctrl K
        </kbd>
      </button>
      {isOpen && <SearchDialog onClose={() => setIsOpen(false)} />}
    </>
  );
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const hasSettingsAccess = useSettingsAccess();
  const dialog = useModalDialog(onClose);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [players, setPlayers] = useState<Player[]>();
  const [items, setItems] = useState<AuctionItem[]>();
  const [hasFailed, setHasFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  // After the dialog has opened with the focus on itself.
  useLayoutEffect(() => inputRef.current?.focus(), []);

  useEffect(() => {
    let isWanted = true;
    const fail = () => isWanted && setHasFailed(true);
    loadPlayers().then((loaded) => isWanted && setPlayers(loaded), fail);
    loadCatalog().then((loaded) => isWanted && setItems(loaded), fail);
    return () => {
      isWanted = false;
    };
  }, []);

  const index = useMemo(() => indexItems(items ?? []), [items]);
  // Typing stays quick: the list of a few thousand items follows it.
  const wanted = useDeferredValue(query);
  const groups = useMemo((): Group[] => {
    const words = foldWords(wanted);
    const matches = (text: string) => {
      const folded = foldText(text);
      return words.every((word) => folded.includes(word));
    };
    const pages = DESTINATIONS.filter(
      ({ needsSettingsAccess }) => hasSettingsAccess || !needsSettingsAccess,
    ).flatMap(({ label: section, icon, pages }) =>
      pages
        .filter(({ label }) => matches(`${label} ${section}`))
        .map(({ href, label, rail }) => ({
          href,
          label,
          supporting: label === section ? "" : section,
          icon: (
            <Icon
              path={rail?.icon ?? icon}
              className="text-on-surface-variant"
            />
          ),
        })),
    );
    if (words.length === 0) return [{ title: "Разделы", results: pages }];
    return [
      {
        title: "Игроки",
        results: (players ?? [])
          .filter(({ name }) => matches(name))
          .map(({ name, rank }) => ({
            href: playerPath(name),
            label: name,
            supporting: RANK_BY_ID[rank]?.label ?? rank,
            icon: <RankIcon rank={rank} size={24} />,
          })),
      },
      { title: "Разделы", results: pages },
      {
        title: "Предметы",
        results: searchItems(index, wanted)
          .slice(0, MAX_ITEMS)
          .map((item) => ({
            href: `/items/${item.id}`,
            label: item.name,
            supporting: auctionCategoryLabel(item.category),
            icon: <GearIcon item={item} size={32} />,
          })),
      },
    ].filter(({ results }) => results.length > 0);
  }, [index, hasSettingsAccess, players, wanted]);

  const results = groups.flatMap(({ results }) => results);

  function open(href: string) {
    if (!confirmLeaving(href)) return;
    onClose();
    router.push(href);
  }

  function handleKey(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = Math.min(results.length - 1, Math.max(0, active + step));
      setActive(next);
      document
        .getElementById(`${listId}-${next}`)
        ?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      open(results[active].href);
    }
  }

  const isLoading = !players || !items;
  return (
    <dialog
      {...dialog}
      aria-label="Поиск по сайту"
      className="m-0 h-dvh max-h-none w-dvw max-w-none border-0 bg-surface-container-high p-0 text-on-surface outline-none backdrop:bg-scrim/50 medium:mx-auto medium:mt-2 medium:h-fit medium:w-[min(640px,calc(100vw-48px))] medium:rounded-lg medium:shadow-level3"
    >
      <div className="flex h-full max-h-dvh flex-col medium:max-h-[min(640px,calc(100dvh-32px))]">
        <div className="flex h-16 flex-none items-center gap-3 border-b border-solid border-outline-variant pr-2 pl-4">
          <Icon path={SEARCH} className="text-on-surface-variant" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={handleKey}
            placeholder={PLACEHOLDER}
            role="combobox"
            aria-label="Что найти"
            aria-autocomplete="list"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={
              results[active] ? `${listId}-${active}` : undefined
            }
            className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-body-large outline-none placeholder:text-on-surface-variant"
          />
          <button
            type="button"
            aria-label="Закрыть поиск"
            onClick={onClose}
            className={`${ICON_BUTTON} size-10`}
          >
            <Icon path={CLOSE} />
          </button>
        </div>
        <div
          id={listId}
          role="listbox"
          aria-label="Найденное"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2"
        >
          {groups.map((group) => (
            <div key={group.title} role="group" aria-label={group.title}>
              <div className="px-4 pt-2 pb-1 text-label-large text-on-surface-variant">
                {group.title}
              </div>
              {group.results.map((result) => {
                const { href, label, supporting, icon } = result;
                const at = results.indexOf(result);
                return (
                  <div
                    key={href}
                    id={`${listId}-${at}`}
                    role="option"
                    aria-selected={at === active}
                    onMouseMove={() => setActive(at)}
                    onClick={() => open(href)}
                    className={`flex min-h-12 cursor-pointer items-center gap-3 px-4 py-1.5 ${
                      at === active ? "bg-on-surface/8" : ""
                    }`}
                  >
                    <span className="grid w-8 flex-none place-items-center">
                      {icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-body-large">
                      {label}
                    </span>
                    <span className="max-w-[45%] flex-none truncate text-body-medium text-on-surface-variant">
                      {supporting}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
          {results.length === 0 && (
            <div className="px-4 py-6 text-center text-body-medium text-on-surface-variant">
              {hasFailed
                ? "Не удалось загрузить данные для поиска"
                : isLoading
                  ? "Ищу…"
                  : "Ничего не нашлось"}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
