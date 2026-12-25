"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, useEffect } from "react";
import { Icon } from "@/components/ui/Icon";
import { ClanBadge } from "./ClanBadge";
import {
  DESTINATIONS,
  destinationOf,
  pageOf,
  railItemsOf,
  type Destination,
} from "./destinations";
import { rememberVisit, useListHref, useSectionPage } from "./last-visit";
import { useSettingsAccess } from "./settings-access";

function NavigationLink({
  href,
  label,
  icon,
  activeIcon,
  isActive,
  className,
}: {
  href: string;
  label: string;
  icon: string;
  activeIcon: string;
  isActive: boolean;
  className: string;
}) {
  return (
    <Link
      href={href}
      aria-current={isActive ? "true" : undefined}
      className={`group flex flex-col items-center justify-center gap-1 text-label-medium no-underline -outline-offset-3 ${
        isActive ? "text-on-surface" : "text-on-surface-variant"
      } ${className}`}
    >
      {/* The whole link reacts to the pointer, and only its indicator shows it. */}
      <span
        className={`grid h-8 w-14 place-items-center rounded-full state-layer group-hover:[--state-opacity:8%] group-active:[--state-opacity:12%] ${
          isActive ? "bg-secondary-container text-on-secondary-container" : ""
        }`}
      >
        <Icon path={isActive ? activeIcon : icon} />
      </span>
      {label}
    </Link>
  );
}

function DestinationLink({
  destination,
  isActive,
  className,
}: {
  destination: Destination;
  isActive: boolean;
  className: string;
}) {
  const { label, icon, activeIcon, pages } = destination;
  // Another section opens where it was left. The current one starts over.
  const page = useSectionPage(label, pages[0].href);
  const href = useListHref(page);
  return (
    <NavigationLink
      href={isActive ? pages[0].href : href}
      label={label}
      icon={icon}
      activeIcon={activeIcon}
      isActive={isActive}
      className={className}
    />
  );
}

/** A page on the rail. It opens as it was left, unless it is open. */
function RailPageLink({
  href,
  isOn,
  ...link
}: {
  href: string;
  label: string;
  icon: string;
  activeIcon: string;
  /** It or one of its items is open. */
  isActive: boolean;
  /** The list itself is open, and the link then clears its filters. */
  isOn: boolean;
}) {
  const remembered = useListHref(href);
  return (
    <NavigationLink
      href={isOn ? href : remembered}
      {...link}
      className="h-14 w-full flex-none"
    />
  );
}

function useDestinations() {
  const pathname = usePathname();
  const hasSettingsAccess = useSettingsAccess();
  const current = destinationOf(pathname);
  return {
    pathname,
    current,
    destinations: DESTINATIONS.filter(
      (destination) =>
        hasSettingsAccess ||
        !destination.needsSettingsAccess ||
        destination === current,
    ),
  };
}

/**
 * From the medium window class. The clan's badge is above it, in the place of a menu button.
 * Each page is a destination on it, and a line parts the sections.
 */
export function NavigationRail() {
  const { pathname, current, destinations } = useDestinations();
  const currentPage = current && pageOf(current, pathname);
  return (
    <nav
      aria-label="Разделы"
      className="fixed inset-y-0 left-0 z-40 hidden w-20 flex-col items-center gap-1 overflow-y-auto bg-surface pb-4 medium:flex"
    >
      <Link
        href="/clan"
        title="На страницу клана"
        className="mt-4 mb-3 flex-none no-underline"
      >
        <ClanBadge />
      </Link>
      {destinations.map((destination, index) => (
        <Fragment key={destination.label}>
          {index > 0 && (
            <div
              aria-hidden="true"
              className="my-1 h-px w-8 flex-none bg-outline-variant"
            />
          )}
          {railItemsOf(destination).map(({ page, ...item }) => (
            <RailPageLink
              key={page.href}
              href={page.href}
              {...item}
              isActive={page === currentPage}
              isOn={pathname === page.href}
            />
          ))}
        </Fragment>
      ))}
    </nav>
  );
}

/** In the compact window class. */
export function NavigationBar() {
  const { current, destinations } = useDestinations();
  return (
    <nav
      aria-label="Разделы"
      className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col bg-surface-container pb-[env(safe-area-inset-bottom)] medium:hidden"
    >
      {destinations.map((destination) => (
        <DestinationLink
          key={destination.label}
          destination={destination}
          isActive={destination === current}
          className="h-16"
        />
      ))}
    </nav>
  );
}

/** Notes each visit, for the links that bring a list or a section back as it was left. */
export function VisitRecorder() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    const destination = destinationOf(pathname);
    if (!destination) return;
    rememberVisit({
      section: destination.label,
      page: pageOf(destination, pathname).href,
      pathname,
      search,
    });
  }, [pathname, search]);
  return null;
}

function SectionTab({
  href,
  label,
  isActive,
  isOn,
}: {
  href: string;
  label: string;
  isActive: boolean;
  /** Its list itself is open, and the tab then clears its filters. */
  isOn: boolean;
}) {
  const remembered = useListHref(href);
  return (
    <Link
      href={isOn ? href : remembered}
      aria-current={isActive ? "page" : undefined}
      className={`flex h-12 flex-none state-layer px-3 text-title-small no-underline -outline-offset-3 ${
        isActive ? "text-primary" : "text-on-surface-variant"
      }`}
    >
      <span className="relative flex items-center">
        {label}
        {isActive && (
          <span className="absolute inset-x-0 bottom-0 h-0.75 rounded-t-full bg-primary" />
        )}
      </span>
    </Link>
  );
}

/**
 * The pages of the current section, with the bar on a phone. They scroll away with the page,
 * unlike the app bar. The rail has each page itself.
 */
export function SectionTabs() {
  const pathname = usePathname();
  const destination = destinationOf(pathname);
  if (!destination || destination.pages.length < 2) return null;
  const current = pageOf(destination, pathname);
  return (
    <nav
      aria-label={destination.label}
      className="flex scrollbar-none overflow-x-auto border-b border-solid border-outline-variant px-1 medium:hidden"
    >
      {destination.pages.map((page) => (
        <SectionTab
          key={page.href}
          href={page.href}
          label={page.label}
          isActive={page === current}
          isOn={pathname === page.href}
        />
      ))}
    </nav>
  );
}
