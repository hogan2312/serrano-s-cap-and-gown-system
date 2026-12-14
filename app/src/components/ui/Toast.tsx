import { useEffect } from "react";

type ToastType = "success" | "danger" | "info";

interface ToastProps {
  id: number;
  message: string;
  type?: ToastType;
  duration?: number;
  onDismiss: () => void;
}

export function Toast({ id, message, type = "success", duration = 4500, onDismiss }: ToastProps) {
  useEffect(() => {
    const timeout = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timeout);
  }, [id, duration, onDismiss]);

  return (
    <div className={`app-toast app-toast--${type}`} role={type === "danger" ? "alert" : "status"} aria-live={type === "danger" ? "assertive" : "polite"}>
      <span className="app-toast__indicator" aria-hidden="true">{type === "danger" ? "!" : type === "info" ? "i" : "✓"}</span>
      <p className="app-toast__message">{message}</p>
      <button className="app-toast__close" type="button" onClick={onDismiss} aria-label="Dismiss notification">×</button>
      <span key={id} className="app-toast__timer" style={{ animationDuration: `${duration}ms` }} />
    </div>
  );
}
