import Link from "next/link";
import { chip } from "@/components/ui/styles";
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
      <nav aria-label="Разделы предметов" className="flex flex-wrap gap-2">
        {hasAll && (
          <ChipLink href={groupHref(null)} isActive={browse.group === null}>
            Все
          </ChipLink>
        )}
        {ITEM_GROUPS.map(({ id, label }) => (
          <ChipLink
            key={id}
            href={groupHref(id)}
            isActive={id === browse.group}
          >
            {label}
          </ChipLink>
        ))}
      </nav>
      {classes.length > 1 && (
        <nav
          aria-label="Классы"
          className="flex flex-wrap gap-2 border-t border-solid border-outline-variant/50 pt-3"
        >
          <ChipLink
            href={browseHref(basePath, browse, { class: null })}
            isActive={browse.class === null}
          >
            Все
          </ChipLink>
          {classes.map((name) => (
            <ChipLink
              key={name}
              href={browseHref(basePath, browse, { class: name })}
              isActive={name === browse.class}
            >
              {name}
            </ChipLink>
          ))}
        </nav>
      )}
    </div>
  );
}

function ChipLink({
  href,
  isActive,
  children,
}: {
  href: string;
  isActive: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={false}
      aria-current={isActive ? "true" : undefined}
      className={chip(isActive)}
    >
      {children}
    </Link>
  );
}
