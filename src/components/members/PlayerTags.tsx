import { tagClassName } from "@/lib/members/tags";

const SIZES = {
  small: "h-4.5 px-1.25 text-label-small",
  large: "h-6.5 px-2.5 text-body-medium",
};

/** Goes next to a nickname, in a row that may wrap. */
export function PlayerTags({
  tags,
  size = "small",
}: {
  tags: string[];
  size?: keyof typeof SIZES;
}) {
  return tags.map((tag) => (
    <span
      key={tag}
      data-tag={tag}
      className={`inline-flex flex-none items-center rounded-xs font-medium whitespace-nowrap ${SIZES[size]} ${tagClassName(tag)}`}
    >
      {tag}
    </span>
  ));
}
