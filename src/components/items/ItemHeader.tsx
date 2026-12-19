import Link from "next/link";
import type { ReactNode } from "react";
import { GearIcon } from "@/components/gear/GearIcon";
import { auctionCategoryLabel, type AuctionItem } from "@/lib/auction/auction";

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
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-solid border-line pb-4">
      <GearIcon item={item} size={56} />
      <div className="min-w-45 flex-1">
        <div className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
          <Link href={section.href} className="text-muted no-underline">
            {section.label}
          </Link>{" "}
          · {auctionCategoryLabel(item.category)}
        </div>
        <h1 className="mt-1 truncate text-[clamp(22px,3vw,28px)] leading-[1.15] font-semibold tracking-[-0.01em]">
          {item.name}
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export const HEADER_LINK =
  "flex h-9 items-center rounded-md border border-solid border-line bg-surface px-3 text-[13.5px] font-medium text-ink-soft no-underline hover:bg-hover";
