import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

const HOLD_MS = 1500;

type Props = {
  /** Resting label, e.g. "Hold to delete". */
  label: string;
  /** Shown once the hold completes, e.g. "Deleting…". */
  busyLabel: string;
  onComplete: () => void;
  /** True while the action is running. */
  loading?: boolean;
  disabled?: boolean;
  /** "solid" is the large dialog button; "inline" sits in table rows and menus. */
  appearance?: "solid" | "inline";
  className?: string;
  role?: string;
  "aria-label"?: string;
};

/**
 * A destructive button that only fires after a sustained press. The button turns into a
 * progress bar while held; letting go, sliding off or scrolling cancels it.
 */
export function HoldButton({ label, busyLabel, onComplete, loading = false, disabled = false, appearance = "solid", className = "", role, "aria-label": ariaLabel }: Props) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const [armed, setArmed] = useState(false);
  const [hint, setHint] = useState(false);
  const frame = useRef(0);
  const startedAt = useRef(0);
  const complete = useRef(onComplete);
  complete.current = onComplete;

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Reset if the action finished (or failed) and the button is still on screen.
  useEffect(() => {
    if (!done || loading) return;
    const timer = window.setTimeout(() => { setDone(false); setProgress(0); }, 700);
    return () => window.clearTimeout(timer);
  }, [done, loading]);

  useEffect(() => {
    if (!armed && !hint) return;
    const timer = window.setTimeout(() => { setArmed(false); setHint(false); }, armed ? 4000 : 1800);
    return () => window.clearTimeout(timer);
  }, [armed, hint]);

  function finish() {
    setHolding(false);
    setArmed(false);
    setDone(true);
    setProgress(1);
    navigator.vibrate?.(30);
    complete.current();
  }

  function start() {
    if (disabled || loading || done || holding) return;
    setHint(false);
    setHolding(true);
    startedAt.current = performance.now();
    const tick = (now: number) => {
      const next = Math.min(1, Math.max(0, (now - startedAt.current) / HOLD_MS));
      setProgress(next);
      if (next < 1) frame.current = requestAnimationFrame(tick);
      else finish();
    };
    frame.current = requestAnimationFrame(tick);
  }

  function cancel() {
    if (!holding) return;
    cancelAnimationFrame(frame.current);
    setHolding(false);
    setProgress(0);
    setHint(true);
  }

  // Touch pointers stay captured by the button, so "leave" has to be worked out by position.
  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (!holding) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) cancel();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) start();
  }

  const running = done || loading;
  const text = running ? busyLabel
    : holding ? `Keep holding… ${Math.round(progress * 100)}%`
    : armed ? "Press again to confirm"
    : hint ? "Hold longer"
    : label;

  return (
    <button
      type="button"
      role={role}
      className={`hold-button hold-button--${appearance}${holding ? " is-holding" : ""}${running ? " is-running" : ""} ${className}`.trim()}
      style={{ "--hold": running ? 1 : progress } as CSSProperties}
      disabled={disabled || running}
      aria-label={ariaLabel}
      aria-busy={running || undefined}
      onPointerDown={(event) => { if (event.button === 0) start(); }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onPointerMove={onPointerMove}
      onBlur={cancel}
      onKeyDown={onKeyDown}
      onKeyUp={cancel}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        // Screen readers and voice control cannot press and hold: they click twice instead.
        if (event.detail !== 0 || disabled || running) return;
        if (armed) finish();
        else setArmed(true);
      }}
    >
      <span className="hold-button__text">{text}</span>
      <span className="hold-button__fill" aria-hidden="true"><span className="hold-button__text">{text}</span></span>
    </button>
  );
}
