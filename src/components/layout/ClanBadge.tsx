/** The clan's tag in the colour that the site's colours are made from. */
export function ClanBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`flex h-8 flex-none items-center rounded-sm bg-primary-fixed px-2 font-mono text-label-medium font-bold text-on-primary-fixed ${className}`}
    >
      MOZG
    </span>
  );
}
