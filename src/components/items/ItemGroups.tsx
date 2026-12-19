import Link from "next/link";
import { browseHref, type Browse } from "@/lib/auction/browse";
import { ITEM_GROUPS } from "@/lib/auction/groups";

/** The sections of a list of items, and the classes of the open one. */
export function ItemGroups({
  basePath,
  browse,
  classes,
  hasAll = false,
}: {
  basePath: string;
  browse: Browse;
  classes: string[];
  /** Whether there is a section with everything. */
  hasAll?: boolean;
}) {
  // The ranks and classes differ from one section to the next.
  const groupHref = (group: string | null) =>
    browseHref(basePath, browse, { group, class: null, rank: null });

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Разделы предметов" className="flex flex-wrap gap-1.5">
        {hasAll && (
          <Chip href={groupHref(null)} isActive={browse.group === null}>
            Все
          </Chip>
        )}
        {ITEM_GROUPS.map(({ id, label }) => (
          <Chip key={id} href={groupHref(id)} isActive={id === browse.group}>
            {label}
          </Chip>
        ))}
      </nav>
      {classes.length > 1 && (
        <nav aria-label="Классы" className="flex flex-wrap gap-1">
          <Chip
            href={browseHref(basePath, browse, { class: null })}
            isActive={browse.class === null}
            isSmall
          >
            Все
          </Chip>
          {classes.map((name) => (
            <Chip
              key={name}
              href={browseHref(basePath, browse, { class: name })}
              isActive={name === browse.class}
              isSmall
            >
              {name}
            </Chip>
          ))}
        </nav>
      )}
    </div>
  );
}

function Chip({
  href,
  isActive,
  isSmall = false,
  children,
}: {
  href: string;
  isActive: boolean;
  isSmall?: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={false}
      aria-current={isActive ? "true" : undefined}
      className={`flex items-center rounded-md no-underline ${
        isSmall ? "h-7 px-2.5 text-[12.5px]" : "h-8.5 px-3 text-[13.5px]"
      } ${
        isActive
          ? "bg-tone-lime-93 font-semibold text-ink"
          : isSmall
            ? "font-medium text-ink-soft hover:bg-hover"
            : "bg-surface font-medium text-ink-soft hover:bg-hover"
      }`}
    >
      {children}
    </Link>
  );
}
