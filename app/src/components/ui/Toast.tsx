import { useEffect, useRef } from "react";

export type ToastType = "success" | "danger" | "info" | "warning";

interface ToastProps {
  id: string | number;
  message: string;
  type?: ToastType;
  duration?: number;
  onDismiss: () => void;
}

export function Toast({ id, message, type = "success", duration = 4500, onDismiss }: ToastProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const timeout = window.setTimeout(() => onDismissRef.current(), duration);
    return () => window.clearTimeout(timeout);
  }, [id, duration]);

  const icon = type === "danger" ? "!" : type === "info" ? "i" : type === "warning" ? "!" : "✓";
  return (
    <div className={`app-toast app-toast--${type}`} role={type === "danger" ? "alert" : "status"} aria-live={type === "danger" ? "assertive" : "polite"} aria-atomic="true">
      <span className="app-toast__indicator" aria-hidden="true">{icon}</span>
      <p className="app-toast__message">{message}</p>
      <button className="app-toast__close" type="button" onClick={onDismiss} aria-label="Dismiss notification">×</button>
      <span key={id} className="app-toast__timer" style={{ animationDuration: `${duration}ms` }} />
    </div>
  );
}
