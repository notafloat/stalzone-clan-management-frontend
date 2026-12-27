"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { MapEngine } from "./engine";

const RADIUS = 52;
const HOLD =
  "pointer-events-auto grid size-14 touch-none place-items-center rounded-full border-0 bg-black/45 text-label-medium text-white select-none active:bg-black/70";

/** A stick for the left thumb and buttons for the right one. The rest of the screen turns the view. */
export function TouchControls({
  engine,
  isFlying,
  isRaised,
  hasTool,
}: {
  engine: MapEngine;
  isFlying: boolean;
  /** Above the controls of a recording, which are higher than the tools. */
  isRaised: boolean;
  hasTool: boolean;
}) {
  const [thumb, setThumb] = useState({ x: 0, y: 0 });
  const [isRunning, setIsRunning] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  function move(event: PointerEvent) {
    if (!start.current) return;
    const x = event.clientX - start.current.x;
    const y = event.clientY - start.current.y;
    const length = Math.max(1, Math.hypot(x, y) / RADIUS);
    const next = { x: x / length, y: y / length };
    setThumb(next);
    engine.setStick({ right: next.x / RADIUS, ahead: -next.y / RADIUS });
  }

  function stop() {
    start.current = null;
    setThumb({ x: 0, y: 0 });
    engine.setStick({ right: 0, ahead: 0 });
  }

  const rise = (up: number) => ({
    onPointerDown: () => engine.setStick({ up }),
    onPointerUp: () => engine.setStick({ up: 0 }),
    onPointerCancel: () => engine.setStick({ up: 0 }),
    onPointerLeave: () => engine.setStick({ up: 0 }),
  });

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 flex items-end justify-between px-4 ${isRaised ? "bottom-40" : "bottom-28"}`}
    >
      <div
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          const box = event.currentTarget.getBoundingClientRect();
          start.current = {
            x: box.left + box.width / 2,
            y: box.top + box.height / 2,
          };
          move(event);
        }}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        className="pointer-events-auto grid size-30 touch-none place-items-center rounded-full bg-black/35"
      >
        <span
          className="size-12 rounded-full bg-white/80"
          style={{ transform: `translate(${thumb.x}px, ${thumb.y}px)` }}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {isFlying ? (
          <>
            <button type="button" className={HOLD} {...rise(1)}>
              Вверх
            </button>
            <button type="button" className={HOLD} {...rise(-1)}>
              Вниз
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={HOLD}
              onPointerDown={() => engine.jump()}
            >
              Прыжок
            </button>
            <button
              type="button"
              className={HOLD}
              onClick={() => engine.changeStance("crouch")}
            >
              Присед
            </button>
          </>
        )}
        <button
          type="button"
          aria-pressed={isRunning}
          className={`${HOLD} ${isRunning ? "outline-2 outline-white" : ""}`}
          onClick={() => {
            engine.setStick({ isRunning: !isRunning });
            setIsRunning(!isRunning);
          }}
        >
          {isFlying ? "Быстро" : "Бег"}
        </button>
        {hasTool && (
          <button type="button" className={HOLD} onClick={() => engine.use()}>
            Готово
          </button>
        )}
      </div>
    </div>
  );
}
