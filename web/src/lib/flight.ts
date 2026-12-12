import { animate } from "motion/react";
import { useLayoutEffect, type RefObject } from "react";

/**
 * MusicRey: a record that "flies" from where it was tapped (a playlist in the library, a pill on Home) to the big
 * record on the page it opens. The tap remembers where the record was; the new page animates its own record from
 * there (a FLIP: first, last, invert, play), so nothing needs to stay mounted across the route change.
 */
const origins = new Map<string, { rect: DOMRect; at: number }>();

/** Remembers where the record that was tapped sits on screen, under a key the next page will ask for. */
export function markFlight(key: string, el: Element | null | undefined) {
  if (el) origins.set(key, { rect: el.getBoundingClientRect(), at: Date.now() });
}

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** On mount, flies `ref` in from the remembered spot (if the tap was just now), then forgets it. */
export function useFlightIn(key: string, ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const origin = origins.get(key);
    origins.delete(key);
    const el = ref.current;
    if (!origin || !el || reduced() || Date.now() - origin.at > 1500) return;
    const to = el.getBoundingClientRect();
    if (!to.width || !origin.rect.width) return;
    const dx = origin.rect.left + origin.rect.width / 2 - (to.left + to.width / 2);
    const dy = origin.rect.top + origin.rect.height / 2 - (to.top + to.height / 2);
    const scale = origin.rect.width / to.width;
    const controls = animate(
      el,
      { x: [dx, 0], y: [dy, 0], scale: [scale, 1], rotate: [-120, 0] },
      { type: "spring", stiffness: 140, damping: 20, mass: 0.9 },
    );
    return () => controls.stop();
  }, [key, ref]);
}
