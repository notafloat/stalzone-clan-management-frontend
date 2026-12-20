import Link from "next/link";
import { GearIcon } from "@/components/gear/GearIcon";
import type { AuctionItem } from "@/lib/auction/auction";
import { CompareToggle } from "./CompareButton";

/** Items as cards that open their page, in the auction or in the directory. */
export function ItemCards({
  items,
  basePath,
  twoRows = false,
  canCompare = false,
}: {
  items: { item: AuctionItem; note: string }[];
  basePath: "/auction" | "/items";
  /** As many as fit in two rows, however wide the screen. */
  twoRows?: boolean;
  /** Each can be added to the comparison. */
  canCompare?: boolean;
}) {
  return (
    <ul
      className={`grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-2 ${
        // Rows of a fixed height, and only two of them showing.
        twoRows ? "max-h-[128px] auto-rows-[60px] overflow-hidden" : ""
      }`}
    >
      {items.map(({ item, note }) => (
        <li
          key={item.id}
          className="flex overflow-hidden rounded-md bg-surface-container-low"
        >
          <Link
            href={`${basePath}/${item.id}`}
            // A list can have hundreds of them.
            prefetch={false}
            className="flex min-w-0 flex-1 items-center gap-3 state-layer px-3 py-2 text-on-surface no-underline -outline-offset-3"
          >
            <GearIcon item={item} size={36} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-label-large">{item.name}</span>
              <span className="truncate text-body-small text-on-surface-variant">
                {note}
              </span>
            </span>
          </Link>
          {canCompare && <CompareToggle item={item} />}
        </li>
      ))}
    </ul>
  );
}
