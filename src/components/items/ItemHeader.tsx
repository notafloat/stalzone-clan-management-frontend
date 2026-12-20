import Link from "next/link";
import type { ReactNode } from "react";
import { GearIcon } from "@/components/gear/GearIcon";
import { ListLink } from "@/components/layout/ListLink";
import { Icon } from "@/components/ui/Icon";
import { CHEVRON_RIGHT } from "@/components/ui/icons";
import { button } from "@/components/ui/styles";
import type { AuctionItem } from "@/lib/auction/auction";
import { classLabel, isInGroup, ITEM_GROUPS } from "@/lib/auction/groups";

const CRUMB =
  "text-primary no-underline hover:underline focus-visible:underline";

/** The list, then its group and class, each opening the list filtered to it. */
function Breadcrumbs({
  item,
  section,
}: {
  item: AuctionItem;
  section: { href: string; label: string };
}) {
  const group = ITEM_GROUPS.find((one) => isInGroup(item, one));
  const itemClass = classLabel(item.category);
  const groupHref = `${section.href}?group=${group?.id}`;
  const separator = <Icon path={CHEVRON_RIGHT} size={16} />;
  return (
    <nav
      aria-label="Путь к предмету"
      className="flex flex-wrap items-center gap-x-1 text-label-medium text-on-surface-variant"
    >
      <ListLink href={section.href} className={CRUMB}>
        {section.label}
      </ListLink>
      {group && (
        <>
          {separator}
          <Link href={groupHref} className={CRUMB}>
            {group.label}
          </Link>
        </>
      )}
      {group && itemClass !== group.label && (
        <>
          {separator}
          <Link
            href={`${groupHref}&class=${encodeURIComponent(itemClass)}`}
            className={CRUMB}
          >
            {itemClass}
          </Link>
        </>
      )}
    </nav>
  );
}

/** The top of an item's page. */
export function ItemHeader({
  item,
  section,
  children,
}: {
  item: AuctionItem;
  /** The list it belongs to. */
  section: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <GearIcon item={item} size={56} />
      <div className="min-w-45 flex-1">
        <Breadcrumbs item={item} section={section} />
        <h1 className="mt-1 text-headline-small text-balance medium:text-headline-medium">
          {item.name}
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export const HEADER_LINK = button("outlined", "small");
