"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** A section opens on its first page, and its pages are tabs under the header. */
const SECTIONS = [
  {
    label: "Клан",
    pages: [
      { href: "/clan", label: "Обзор" },
      { href: "/members", label: "Состав" },
      { href: "/journal", label: "Журнал" },
    ],
  },
  {
    label: "Бой",
    pages: [
      { href: "/squads", label: "Отряды" },
      { href: "/kv", label: "Активность" },
      { href: "/maps", label: "Карты" },
    ],
  },
  {
    label: "Прочее",
    pages: [
      { href: "/auction", label: "Аукцион" },
      { href: "/items", label: "Справочник" },
      { href: "/items/combat", label: "Калькулятор боя" },
    ],
  },
];

const isWithin = (pathname: string | undefined, href: string) =>
  pathname === href || Boolean(pathname?.startsWith(`${href}/`));

/** None on a page outside the sections, such as the admin's. */
const sectionOf = (pathname: string | undefined) =>
  SECTIONS.find(({ pages }) =>
    pages.some(({ href }) => isWithin(pathname, href)),
  );

/** The most exact one: the calculator's address is within the directory's. */
const pageOf = (pages: { href: string }[], pathname: string | undefined) =>
  pages
    .filter(({ href }) => isWithin(pathname, href))
    .sort((a, b) => b.href.length - a.href.length)[0];

export function HeaderNavLinks({ pathname }: { pathname?: string }) {
  const current = sectionOf(pathname);
  return (
    <nav
      aria-label="Разделы"
      className="hidden flex-none gap-0.5 min-[760px]:flex"
    >
      {SECTIONS.map((section) => (
        <Link
          key={section.label}
          href={section.pages[0].href}
          className={`flex h-8 items-center rounded-md px-3 text-sm no-underline ${
            section === current
              ? "bg-tone-lime-93 font-semibold text-ink"
              : "font-medium text-ink-soft hover:bg-hover"
          }`}
        >
          {section.label}
        </Link>
      ))}
    </nav>
  );
}

export function HeaderNav() {
  return <HeaderNavLinks pathname={usePathname()} />;
}

export function MobilePageTitle() {
  const pathname = usePathname();
  const title = isWithin(pathname, "/admin")
    ? "Настройки клана"
    : sectionOf(pathname)?.label;
  return (
    <span className="min-w-0 truncate text-[15px] font-semibold min-[760px]:hidden">
      {title}
    </span>
  );
}

/** The current section's pages. Scrolls away with the page, unlike the header. */
export function SectionTabs() {
  const pathname = usePathname();
  const section = sectionOf(pathname);
  if (!section) return null;
  const current = pageOf(section.pages, pathname);
  return (
    <nav
      aria-label={section.label}
      className="flex h-10 gap-5 border-b border-solid border-line-227 bg-surface px-[clamp(14px,2vw,24px)] font-golos"
    >
      {section.pages.map(({ href, label }) => {
        const isActive = href === current?.href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={`-mb-px flex items-center border-0 border-b-2 border-solid text-[13.5px] whitespace-nowrap no-underline ${
              isActive
                ? "border-[oklch(0.75_0.17_120)] font-semibold text-ink"
                : "border-transparent font-medium text-ink-soft hover:text-ink"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav() {
  const current = sectionOf(usePathname());
  return (
    <nav
      data-bottom-nav
      aria-label="Разделы"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-solid border-line-227 bg-surface pb-[env(safe-area-inset-bottom)] font-golos min-[760px]:hidden"
    >
      {SECTIONS.map((section) => {
        const isActive = section === current;
        return (
          <Link
            key={section.label}
            href={section.pages[0].href}
            className={`flex h-14 flex-col items-center justify-center gap-1 text-[13px] no-underline ${
              isActive ? "font-semibold text-ink" : "font-medium text-muted"
            }`}
          >
            <span
              className={`h-1 w-6 rounded-xs ${isActive ? "bg-[oklch(0.75_0.17_120)]" : "bg-transparent"}`}
            />
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
