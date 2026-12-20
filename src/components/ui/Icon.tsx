/** A Material Symbol from `icons.ts`. Only a picture: the control around it has the name. */
export function Icon({
  path,
  size = 24,
  color = "currentColor",
  className = "",
}: {
  path: string;
  size?: number;
  color?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 -960 960 960"
      width={size}
      height={size}
      fill={color}
      aria-hidden
      className={`flex-none ${className}`}
    >
      <path d={path} />
    </svg>
  );
}
