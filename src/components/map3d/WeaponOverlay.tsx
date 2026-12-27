import { grenadeOf } from "@/lib/map3d/field";
import { GUN, scopeOf } from "@/lib/map3d/weapons";
import type { WeaponState } from "./arsenal";
import { PANEL } from "./ScenePanels";

const TICKS = [-3, -2, -1, 1, 2, 3];

/** What is drawn on the glass, over the map. */
function Sight({ look }: { look: "dot" | "tube" }) {
  if (look === "dot") {
    return (
      <span className="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-[#ff3b30] shadow-[0_0_6px_1px_rgb(255_59_48/0.8)]" />
    );
  }
  return (
    <>
      <span className="absolute top-1/2 left-1/2 aspect-square h-[86%] max-w-[96%] -translate-1/2 rounded-full shadow-[0_0_0_200vmax_#050606,inset_0_0_48px_18px_rgb(0_0_0/0.75)]" />
      <svg
        viewBox="-100 -100 200 200"
        className="absolute top-1/2 left-1/2 aspect-square h-[86%] max-w-[96%] -translate-1/2 stroke-black"
      >
        <path d="M-99 0H-30M30 0H99M0 99V30" strokeWidth="1.6" />
        <path d="M-30 0H-4M4 0H30M0 30V4M0 -30V-4" strokeWidth="0.45" />
        {TICKS.map((tick) => (
          <path
            key={tick}
            d={`M${tick * 8} -1.6v3.2${tick > 0 ? `M-1.6 ${tick * 8}h3.2` : ""}`}
            strokeWidth="0.45"
          />
        ))}
        <circle r="0.8" className="fill-[#ff3b30] stroke-none" />
      </svg>
    </>
  );
}

/** The sight before the eye, and what is left in the magazine. */
export function WeaponOverlay({ weapon }: { weapon: WeaponState }) {
  const { held, ammo, isLoading, isAimed, zoom } = weapon;
  const { label, look } = scopeOf(weapon.scope);
  const isGun = held === "gun";
  return (
    <div
      aria-hidden
      data-weapon={held}
      data-aimed={isAimed}
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {isAimed && isGun && look !== "iron" && <Sight look={look} />}
      <div
        className={`${PANEL} absolute right-3 bottom-36 flex flex-col items-end px-3 py-2`}
      >
        <span className="font-mono text-title-large">
          {ammo}
          <span className="text-label-large opacity-60">
            {" "}
            / {isGun ? GUN.magazine : 1}
          </span>
        </span>
        <span className="text-label-medium text-on-surface-variant">
          {isLoading
            ? "Перезарядка…"
            : isGun
              ? `${label} ×${zoom.toLocaleString("ru-RU")}`
              : grenadeOf(held).label}
        </span>
      </div>
    </div>
  );
}
