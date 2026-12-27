import {
  CALCULATE,
  CALCULATE_FILLED,
  CATEGORY,
  CATEGORY_FILLED,
  DASHBOARD,
  DASHBOARD_FILLED,
  EVENT_AVAILABLE,
  EVENT_AVAILABLE_FILLED,
  GAVEL,
  GROUPS,
  GROUPS_FILLED,
  HISTORY,
  MAP,
  MAP_FILLED,
  MENU_BOOK,
  MENU_BOOK_FILLED,
  SETTINGS,
  SETTINGS_FILLED,
  SWORDS,
  SWORDS_FILLED,
  VIEW_IN_AR,
  VIEW_IN_AR_FILLED,
} from "@/components/ui/icons";

export type Page = {
  href: string;
  label: string;
  /** How it shows on the navigation rail. The section's own label and icons by default. */
  rail?: { label: string; icon: string; activeIcon: string };
};

export type Destination = {
  label: string;
  icon: string;
  activeIcon: string;
  pages: Page[];
  /** Only shown to those who may open the settings. */
  needsSettingsAccess?: boolean;
};

/**
 * The site's sections, in the order of the navigation. On the rail each page is a destination of
 * its own, grouped by section. The bar at the bottom of a phone has room for fewer: there a
 * section opens on its first page, and its pages are tabs under the top app bar.
 */
export const DESTINATIONS: Destination[] = [
  {
    label: "Клан",
    icon: GROUPS,
    activeIcon: GROUPS_FILLED,
    pages: [
      {
        href: "/clan",
        label: "Обзор",
        rail: {
          label: "Обзор",
          icon: DASHBOARD,
          activeIcon: DASHBOARD_FILLED,
        },
      },
      {
        href: "/members",
        label: "Состав",
        rail: { label: "Состав", icon: GROUPS, activeIcon: GROUPS_FILLED },
      },
    ],
  },
  {
    label: "Бой",
    icon: SWORDS,
    activeIcon: SWORDS_FILLED,
    pages: [
      {
        href: "/squads",
        label: "Отряды",
        rail: { label: "Отряды", icon: SWORDS, activeIcon: SWORDS_FILLED },
      },
      {
        href: "/kv",
        label: "Активность",
        rail: {
          label: "Активность",
          icon: EVENT_AVAILABLE,
          activeIcon: EVENT_AVAILABLE_FILLED,
        },
      },
      {
        href: "/maps",
        label: "Карты",
        rail: { label: "Карты", icon: MAP, activeIcon: MAP_FILLED },
      },
      {
        href: "/maps/3d",
        label: "3D-карта",
        rail: {
          label: "3D-карта",
          icon: VIEW_IN_AR,
          activeIcon: VIEW_IN_AR_FILLED,
        },
      },
    ],
  },
  {
    label: "Журнал",
    icon: HISTORY,
    activeIcon: HISTORY,
    pages: [{ href: "/journal", label: "Журнал" }],
  },
  {
    label: "Прочее",
    icon: CATEGORY,
    activeIcon: CATEGORY_FILLED,
    pages: [
      {
        href: "/auction",
        label: "Аукцион",
        // It has no filled form.
        rail: { label: "Аукцион", icon: GAVEL, activeIcon: GAVEL },
      },
      {
        href: "/items",
        label: "Справочник",
        rail: {
          label: "Справочник",
          icon: MENU_BOOK,
          activeIcon: MENU_BOOK_FILLED,
        },
      },
      {
        href: "/items/combat",
        label: "Калькулятор боя",
        rail: {
          label: "Калькулятор",
          icon: CALCULATE,
          activeIcon: CALCULATE_FILLED,
        },
      },
    ],
  },
  {
    label: "Настройки",
    icon: SETTINGS,
    activeIcon: SETTINGS_FILLED,
    pages: [{ href: "/admin", label: "Настройки клана" }],
    needsSettingsAccess: true,
  },
];

const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/** None on a page outside the sections. */
export const destinationOf = (pathname: string) =>
  DESTINATIONS.find(({ pages }) =>
    pages.some(({ href }) => isWithin(pathname, href)),
  );

/** A section's pages as the rail shows them. */
export const railItemsOf = (destination: Destination) =>
  destination.pages.map((page) => {
    const { label, icon, activeIcon } = page.rail ?? destination;
    return { page, label, icon, activeIcon };
  });

/** The most exact one: the calculator's address is within the directory's. */
export const pageOf = ({ pages }: Destination, pathname: string) =>
  pages
    .filter(({ href }) => isWithin(pathname, href))
    .sort((a, b) => b.href.length - a.href.length)[0];
