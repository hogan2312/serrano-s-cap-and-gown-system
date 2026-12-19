import { useCallback, useRef } from "react";
import type { PointerEvent } from "react";

/** Subtle cursor attraction for explicitly opted-in primary actions only. */
export function useMagnetic(enabled = false, maxOffset = 5) {
  const ref = useRef<HTMLButtonElement | null>(null);

  const onPointerMove = useCallback((e: PointerEvent<HTMLButtonElement>) => {
    if (!enabled || e.pointerType !== "mouse" || !ref.current) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia?.("(pointer: coarse)").matches) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width / 2)) * maxOffset;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height / 2)) * maxOffset;
    const x = Math.max(-maxOffset, Math.min(maxOffset, dx));
    const y = Math.max(-maxOffset, Math.min(maxOffset, dy));
    ref.current.style.setProperty("--magnetic-x", `${x.toFixed(2)}px`);
    ref.current.style.setProperty("--magnetic-y", `${y.toFixed(2)}px`);
    ref.current.classList.add("is-magnetic");
  }, [enabled, maxOffset]);

  const onPointerLeave = useCallback(() => {
    if (!ref.current) return;
    ref.current.style.removeProperty("--magnetic-x");
    ref.current.style.removeProperty("--magnetic-y");
    ref.current.classList.remove("is-magnetic");
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}
