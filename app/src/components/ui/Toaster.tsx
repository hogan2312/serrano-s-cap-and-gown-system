import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { dismiss, getToasts, subscribe, type ToastItem } from "../../lib/toast";

const ICONS = { success: "✓", info: "i", warning: "!", danger: "!" } as const;

function Toast({ item }: { item: ToastItem }) {
  useEffect(() => {
    if (!item.duration) return;
    const timer = window.setTimeout(() => dismiss(item.id), item.duration);
    return () => window.clearTimeout(timer);
  }, [item]);

  const close = () => { item.onDismiss?.(); dismiss(item.id); };
  return (
    <div className={`toast toast--${item.type}`} role={item.type === "danger" ? "alert" : "status"}>
      <span className="toast__icon" aria-hidden="true">{ICONS[item.type]}</span>
      <div className="toast__body">
        {item.title && <strong>{item.title}</strong>}
        <p>{item.message}</p>
        {item.actions && (
          <div className="toast__actions">
            {item.actions.map((action) => (
              <button type="button" key={action.label} className={action.primary ? "is-primary" : undefined} onClick={action.onClick}>{action.label}</button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="toast__close" onClick={close} aria-label="Dismiss message">×</button>
    </div>
  );
}

/** Rendered once, on <body>, above every dialog and its blurred backdrop. */
export function Toaster() {
  const items = useSyncExternalStore(subscribe, getToasts);
  return createPortal(
    <div className="toaster">{items.map((item) => <Toast key={item.id} item={item} />)}</div>,
    document.body,
  );
}
