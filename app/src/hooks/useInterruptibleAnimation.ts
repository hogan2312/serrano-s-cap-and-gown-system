import { useCallback, useEffect, useRef } from "react";

/**
 * Interruptible WAAPI / rAF runner: cancels any in-flight animation before starting
 * the next so rapid clicks, scrubs, or route changes never queue up.
 */
export function useInterruptibleAnimation() {
  const animRef = useRef<Animation | null>(null);
  const rafRef = useRef<number | null>(null);

  const cancel = useCallback(() => {
    if (animRef.current) {
      animRef.current.cancel();
      animRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const runKeyframes = useCallback(
    (
      element: HTMLElement | null,
      keyframes: Keyframe[] | PropertyIndexedKeyframes,
      options: KeyframeAnimationOptions,
    ) => {
      cancel();
      if (!element || typeof element.animate !== "function") return null;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
      const anim = element.animate(keyframes, options);
      animRef.current = anim;
      anim.onfinish = () => {
        if (animRef.current === anim) animRef.current = null;
      };
      return anim;
    },
    [cancel],
  );

  useEffect(() => cancel, [cancel]);

  return { cancel, runKeyframes, rafRef };
}
