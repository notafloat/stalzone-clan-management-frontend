/** The clan's tag in the colours of the site's icon. */
export function ClanBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`flex h-8 flex-none items-center rounded-sm bg-primary-fixed px-2 font-mono text-label-medium font-bold text-on-primary-fixed ${className}`}
    >
      MOZG
    </span>
  );
}
