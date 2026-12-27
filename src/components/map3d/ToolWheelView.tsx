import {
  countPlaced,
  GRENADES,
  STRUCTURES,
  type Box,
  type Placed,
  type StructureKind,
} from "@/lib/map3d/field";
import { WHEEL_HOLE, WHEEL_RADIUS, WHEELS, type WheelView } from "./tool-wheel";
import type { Tool } from "./tools";

const SIZE = WHEEL_RADIUS * 2;
const LABEL_AT = (WHEEL_RADIUS + WHEEL_HOLE) / 2;
/** Pixels between two slices, the same along their whole length. */
const GAP = 2;

const pointAt = (angle: number, radius: number) =>
  `${WHEEL_RADIUS + Math.sin(angle) * radius} ${WHEEL_RADIUS - Math.cos(angle) * radius}`;

function slicePath(index: number, count: number) {
  const middle = (index / count) * Math.PI * 2;
  const half = Math.PI / count;
  const outer = half - GAP / WHEEL_RADIUS;
  const inner = half - GAP / WHEEL_HOLE;
  return [
    `M ${pointAt(middle - outer, WHEEL_RADIUS)}`,
    `A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 0 1 ${pointAt(middle + outer, WHEEL_RADIUS)}`,
    `L ${pointAt(middle + inner, WHEEL_HOLE)}`,
    `A ${WHEEL_HOLE} ${WHEEL_HOLE} 0 0 0 ${pointAt(middle - inner, WHEEL_HOLE)}`,
    "Z",
  ].join(" ");
}

/** The structure from its front, the same boxes that stand on the map. */
function StructurePicture({ kind }: { kind: StructureKind }) {
  const boxes: readonly Box[] = STRUCTURES.find(({ id }) => id === kind)!.boxes;
  const width = Math.max(
    ...boxes.map(({ at, size }) => Math.abs(at[0]) * 2 + size[0]),
  );
  const height = Math.max(...boxes.map(({ at, size }) => at[1] + size[1] / 2));
  const side = Math.max(width, height * 1.4) * 1.1;
  return (
    <svg
      viewBox={`${-side / 2} ${-height * 1.1} ${side} ${height * 1.15}`}
      className="h-9 w-13"
    >
      {boxes
        .toSorted((a, b) => a.at[2] - b.at[2])
        .map(({ at: [x, y], size: [w, h], colour, tilt = 0 }, index) => (
          <rect
            key={index}
            x={x - w / 2}
            y={-y - h / 2}
            width={w}
            height={h}
            fill={colour}
            stroke="rgb(0 0 0 / 0.45)"
            strokeWidth={side / 60}
            transform={`rotate(${(-tilt * 180) / Math.PI} ${x} ${-y})`}
          />
        ))}
    </svg>
  );
}

function describe(tool: Tool, placed: readonly Placed[]) {
  const structure = STRUCTURES.find(({ id }) => id === tool);
  if (structure) {
    const { id, limit, short } = structure;
    const count = countPlaced(placed, id);
    return {
      label: short,
      detail: limit === null ? "без лимита" : `${count} из ${limit}`,
      isFull: limit !== null && count >= limit,
      picture: <StructurePicture kind={id} />,
    };
  }
  const grenade = GRENADES.find(({ id }) => id === tool);
  if (!grenade) return null;
  const { id, label, radius, seconds, colour } = grenade;
  return {
    label,
    detail: id === "thunder" ? `${radius} м` : `${radius} м · ${seconds} с`,
    isFull: false,
    picture: (
      <span
        className="my-1 size-7 rounded-full shadow-[inset_0_0_0_1.5px_rgb(0_0_0/0.45)]"
        style={{ background: colour }}
      />
    ),
  };
}

/**
 * Only shows what the engine has chosen: the mouse may be caught, so nothing here can be clicked.
 * The same tools are buttons under the map.
 */
export function ToolWheelView({
  view: { kind, at, chosen },
  placed,
}: {
  view: WheelView;
  placed: readonly Placed[];
}) {
  const { title, tools } = WHEELS[kind];
  const picked = chosen && describe(chosen, placed);
  return (
    <div
      aria-hidden
      data-wheel={kind}
      className="pointer-events-none absolute z-10 -translate-1/2 select-none"
      style={{ left: at.x, top: at.y, width: SIZE, height: SIZE }}
    >
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="absolute inset-0 overflow-visible"
      >
        {tools.map((tool, index) => (
          <path
            key={tool}
            d={slicePath(index, tools.length)}
            className={
              tool === chosen
                ? "fill-primary-container"
                : "fill-surface-container/92"
            }
          />
        ))}
        <circle
          cx={WHEEL_RADIUS}
          cy={WHEEL_RADIUS}
          r={WHEEL_HOLE - GAP * 2}
          className="fill-surface-container/92"
        />
      </svg>
      {tools.map((tool, index) => {
        const item = describe(tool, placed);
        if (!item) return null;
        const angle = (index / tools.length) * Math.PI * 2;
        return (
          <div
            key={tool}
            className={`absolute flex w-24 -translate-1/2 flex-col items-center text-center ${
              tool === chosen ? "text-on-primary-container" : "text-on-surface"
            }`}
            style={{
              left: WHEEL_RADIUS + Math.sin(angle) * LABEL_AT,
              top: WHEEL_RADIUS - Math.cos(angle) * LABEL_AT,
            }}
          >
            {item.picture}
            <span className="text-label-large">{item.label}</span>
            <span
              className={`font-mono text-label-small ${item.isFull ? "text-error" : "opacity-75"}`}
            >
              {item.detail}
            </span>
          </div>
        );
      })}
      <div
        className="absolute grid -translate-1/2 place-items-center text-center text-label-medium text-on-surface"
        style={{
          left: WHEEL_RADIUS,
          top: WHEEL_RADIUS,
          width: WHEEL_HOLE * 2 - 16,
        }}
      >
        {picked ? picked.label : title}
      </div>
    </div>
  );
}
