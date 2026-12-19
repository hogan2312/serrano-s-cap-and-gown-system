import { useEffect, useRef, useState } from 'react';

export interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  format?: (val: number) => string;
  className?: string;
}

export function AnimatedCounter({
  value,
  durationMs = 600,
  format = (v) => Math.round(v).toLocaleString(),
  className = '',
}: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || prevValueRef.current === value) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }

    const startValue = prevValueRef.current;
    const delta = value - startValue;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(startValue + delta * eased);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(value);
        prevValueRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  const finalLabel = format(value);

  return (
    <span
      className={className}
      style={{ fontVariantNumeric: 'tabular-nums' }}
      aria-label={finalLabel}
    >
      <span aria-hidden="true">{format(displayValue)}</span>
    </span>
  );
}
