import {
  countPlaced,
  GRENADES,
  isInstant,
  STRUCTURES,
  type Box,
  type Placed,
  type StructureKind,
} from "@/lib/map3d/field";
import { formatZooms, scopeOf, type ScopeId } from "@/lib/map3d/weapons";
import { Icon } from "@/components/ui/Icon";
import {
  CONTENT_COPY,
  DELETE,
  HOME_PIN,
  OPEN_WITH,
  PERSON,
  REDO,
  SYNC,
  UNDO,
  VISIBILITY,
} from "@/components/ui/icons";
import { enemyAfter, type Action } from "./actions";
import {
  isAction,
  isScope,
  WHEEL_HOLE,
  WHEEL_RADIUS,
  type Choice,
  type WheelView,
} from "./tool-wheel";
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

const ACTIONS: Record<Action, { label: string; path?: string }> = {
  "act-move": { label: "Переставить", path: OPEN_WITH },
  "act-left": { label: "Влево 45°", path: UNDO },
  "act-right": { label: "Вправо 45°", path: REDO },
  "act-face": { label: "Лицом ко мне", path: PERSON },
  "act-stand": { label: "Стоя" },
  "act-crouch": { label: "Присед" },
  "act-prone": { label: "Лёжа" },
  "act-see": { label: "Его обзор", path: VISIBILITY },
  "act-copy": { label: "Ещё такую", path: CONTENT_COPY },
  "act-remove": { label: "Убрать", path: DELETE },
  "act-again": { label: "Повторить", path: SYNC },
  "act-origin": { label: "К месту броска", path: HOME_PIN },
};

function describeAction(action: Action) {
  const { label, path } = ACTIONS[action];
  const enemy = enemyAfter(action);
  return {
    label,
    detail: "",
    isFull: false,
    picture: path ? (
      <Icon path={path} size={26} className="mb-0.5" />
    ) : (
      enemy && <StructurePicture kind={enemy} />
    ),
  };
}

function describeScope(id: ScopeId) {
  const { label, look, zooms } = scopeOf(id);
  return {
    label,
    detail: look === "iron" ? "" : formatZooms(zooms),
    isFull: false,
    picture: null,
  };
}

function describe(choice: Choice, placed: readonly Placed[]) {
  if (isAction(choice)) return describeAction(choice);
  if (isScope(choice)) return describeScope(choice);
  return describeTool(choice, placed);
}

function describeTool(tool: Tool, placed: readonly Placed[]) {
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
    detail: isInstant(id) ? `${radius} м` : `${radius} м · ${seconds} с`,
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
  view: { kind, title, choices, at, chosen },
  placed,
}: {
  view: WheelView;
  placed: readonly Placed[];
}) {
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
        {choices.map((choice, index) => (
          <path
            key={choice}
            d={slicePath(index, choices.length)}
            className={
              choice === chosen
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
      {choices.map((choice, index) => {
        const item = describe(choice, placed);
        if (!item) return null;
        const angle = (index / choices.length) * Math.PI * 2;
        return (
          <div
            key={choice}
            className={`absolute flex w-24 -translate-1/2 flex-col items-center text-center ${
              choice === chosen
                ? "text-on-primary-container"
                : "text-on-surface"
            }`}
            style={{
              left: WHEEL_RADIUS + Math.sin(angle) * LABEL_AT,
              top: WHEEL_RADIUS - Math.cos(angle) * LABEL_AT,
            }}
          >
            {item.picture}
            <span className="text-label-large">{item.label}</span>
            {item.detail && (
              <span
                className={`font-mono text-label-small ${item.isFull ? "text-error" : "opacity-75"}`}
              >
                {item.detail}
              </span>
            )}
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
