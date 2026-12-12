import { useRef, type MouseEvent, type PointerEvent } from "react";

/**
 * MusicRey: press and hold (touch) a row to open its menu. iOS's web view never sends `contextmenu` for a long press,
 * so the hold is timed here; Android does send it, and the menu then opens once. Moving the finger (a scroll) cancels.
 */
export interface PressPoint {
  clientX: number;
  clientY: number;
  target: EventTarget | null;
}

const HOLD_MS = 420;
const SLOP = 10;

export function useLongPress(onLong: (at: PressPoint) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const firedAt = useRef(0);
  const clear = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    start.current = null;
  };
  const justFired = (ms: number) => Date.now() - firedAt.current < ms;

  return {
    onPointerDown(e: PointerEvent) {
      if (e.pointerType === "mouse" || e.button !== 0) return;
      clear();
      start.current = { x: e.clientX, y: e.clientY };
      const at = { clientX: e.clientX, clientY: e.clientY, target: e.target };
      timer.current = setTimeout(() => {
        timer.current = undefined;
        firedAt.current = Date.now();
        try {
          navigator.vibrate?.(12);
        } catch {
          /* no vibration here */
        }
        onLong(at);
      }, HOLD_MS);
    },
    onPointerMove(e: PointerEvent) {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > SLOP) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    /** The finger lifting after a hold is not a tap: don't play the song. */
    onClickCapture(e: MouseEvent) {
      if (justFired(800)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    /** Android's own long-press event right after ours: the menu is already open. */
    onContextMenuCapture(e: MouseEvent) {
      if (justFired(1200)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };
}
