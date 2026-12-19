import { useCallback, useRef } from "react";
import type { PointerEvent } from "react";

/**
 * Subtle cursor attraction for primary/hero buttons.
 * Disabled on coarse pointers (mobile) and prefers-reduced-motion.
 */
export function useMagnetic(enabled = false, maxOffset = 6) {
  const ref = useRef<HTMLButtonElement | null>(null);

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLButtonElement>) => {
      if (!enabled || e.pointerType !== "mouse" || !ref.current) return;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      const rect = ref.current.getBoundingClientRect();
      const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * maxOffset;
      const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * maxOffset;
      const clampedX = Math.max(-maxOffset, Math.min(maxOffset, dx));
      const clampedY = Math.max(-maxOffset, Math.min(maxOffset, dy));
      ref.current.style.transform = `translate3d(${clampedX.toFixed(2)}px, ${clampedY.toFixed(2)}px, 0)`;
    },
    [enabled, maxOffset],
  );

  const onPointerLeave = useCallback(() => {
    if (!ref.current) return;
    ref.current.style.transform = "translate3d(0, 0, 0)";
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}
