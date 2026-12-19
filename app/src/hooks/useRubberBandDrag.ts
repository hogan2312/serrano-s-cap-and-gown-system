import { useCallback, useRef } from "react";
import type { PointerEvent } from "react";

/**
 * Adds a small, bounded horizontal resistance effect to an existing drag
 * surface. It does not create a drag interaction; call the handlers only from
 * a surface that already has a meaningful horizontal drag gesture.
 */
export function useRubberBandDrag(maxOffset = 28, resistance = 0.28) {
  const elementRef = useRef<HTMLElement | null>(null);
  const startXRef = useRef<number | null>(null);
  const activePointerRef = useRef<number | null>(null);

  const onPointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" || event.button !== 0) return;
    startXRef.current = event.clientX;
    activePointerRef.current = event.pointerId;
  }, []);

  const onPointerMove = useCallback((event: PointerEvent<HTMLElement>) => {
    const element = elementRef.current;
    if (!element || startXRef.current === null || activePointerRef.current !== event.pointerId) return;
    const raw = event.clientX - startXRef.current;
    const bounded = Math.sign(raw) * Math.min(maxOffset, Math.abs(raw) * resistance);
    element.style.transform = `translate3d(${bounded.toFixed(1)}px, 0, 0)`;
    element.classList.add("is-rubber-banding");
  }, [maxOffset, resistance]);

  const reset = useCallback(() => {
    startXRef.current = null;
    activePointerRef.current = null;
    if (!elementRef.current) return;
    elementRef.current.style.transform = "translate3d(0, 0, 0)";
    elementRef.current.classList.remove("is-rubber-banding");
  }, []);

  return { ref: elementRef, onPointerDown, onPointerMove, onPointerUp: reset, onPointerCancel: reset, onPointerLeave: reset };
}
