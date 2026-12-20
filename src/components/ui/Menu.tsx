"use client";

import Link from "next/link";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type ToggleEvent,
} from "react";
import { Icon } from "./Icon";

/** Between the button and its menu. */
const GAP = 4;

/** Under the button and level with its right side, or over it in the lower half of the window. */
function placeAt(button: HTMLElement): CSSProperties {
  const { top, bottom, right } = button.getBoundingClientRect();
  const isLow = bottom > window.innerHeight * 0.6;
  return {
    // In the page's coordinates, so that the menu scrolls together with its button.
    position: "absolute",
    inset: "auto",
    left: right + window.scrollX,
    top: window.scrollY + (isLow ? top - GAP : bottom + GAP),
    translate: isLow ? "-100% -100%" : "-100% 0",
  };
}

/**
 * A button with a menu. The browser shows it over everything else, and closes it at Escape or at
 * a click beside it.
 */
export function Menu({
  label,
  button,
  buttonClassName,
  header,
  children,
}: {
  label: string;
  /** What is on the button. */
  button: ReactNode;
  buttonClassName: string;
  /** Over the items, such as whose account it is. */
  header?: ReactNode;
  /** `MenuItem`s. Only rendered while the menu is open. */
  children: ReactNode;
}) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  /** Null while the menu is closed. */
  const [place, setPlace] = useState<CSSProperties | null>(null);

  // Also when the router hides the page, or the menu would be open on the way back.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    return () => menu?.hidePopover();
  }, []);

  function handleBeforeToggle(event: ToggleEvent) {
    if (event.newState === "open" && buttonRef.current) {
      setPlace(placeAt(buttonRef.current));
    }
  }

  /** The items stay until the menu is gone: the browser returns the focus from them. */
  function handleToggle(event: ToggleEvent<HTMLDivElement>) {
    if (event.newState === "closed") {
      setPlace(null);
    } else {
      event.currentTarget
        .querySelector<HTMLElement>("[role=menuitem]")
        ?.focus();
    }
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Tab") {
      event.currentTarget.hidePopover();
      return;
    }
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]"),
    ];
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next = {
      ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    items[next]?.focus();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-label={label}
        title={label}
        className={buttonClassName}
      >
        {button}
      </button>
      <div
        ref={menuRef}
        id={id}
        popover="auto"
        onBeforeToggle={handleBeforeToggle}
        onToggle={handleToggle}
        onKeyDown={handleKey}
        onClick={(event) => {
          // Choosing an item closes the menu, unless the item asks to keep it.
          const item = (event.target as Element).closest("[role=menuitem]");
          if (item && !item.hasAttribute("data-keep-open")) {
            event.currentTarget.hidePopover();
          }
        }}
        style={place ?? undefined}
        className="m-0 max-h-[min(80dvh,560px)] w-max max-w-[min(320px,calc(100vw-16px))] min-w-52 overflow-y-auto rounded-md border-0 bg-surface-container p-0 text-on-surface shadow-level2"
      >
        {place && (
          <>
            {header}
            <div role="menu" aria-label={label} className="py-2">
              {children}
            </div>
          </>
        )}
      </div>
    </>
  );
}

const ITEM =
  "state-layer flex min-h-11 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-3 py-2 text-left text-body-medium text-on-surface no-underline -outline-offset-3";

export function MenuItem({
  icon,
  href,
  onClick,
  keepOpen,
  children,
}: {
  icon: string;
  /** A link, or otherwise a button. */
  href?: string;
  onClick?: () => void;
  keepOpen?: boolean;
  children: ReactNode;
}) {
  const content = (
    <>
      <Icon path={icon} size={20} className="text-on-surface-variant" />
      <span className="min-w-0">{children}</span>
    </>
  );
  // Only the arrow keys move between the items, as in any menu.
  return href ? (
    <Link
      href={href}
      role="menuitem"
      tabIndex={-1}
      onClick={onClick}
      className={ITEM}
    >
      {content}
    </Link>
  ) : (
    <button
      type={onClick ? "button" : "submit"}
      role="menuitem"
      tabIndex={-1}
      data-keep-open={keepOpen}
      onClick={onClick}
      className={ITEM}
    >
      {content}
    </button>
  );
}
