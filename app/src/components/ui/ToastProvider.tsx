import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Toast, type ToastType } from "./Toast";

type ToastItem = { id: string; message: string; type: ToastType; duration: number };
type NotifyOptions = { type?: ToastType; duration?: number };
type ToastContextValue = { notify: (message: string, options?: NotifyOptions) => void; dismiss: (id: string) => void; clear: () => void };

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const notify = useCallback((message: string, options: NotifyOptions = {}) => {
    const cleanMessage = message.trim();
    if (!cleanMessage) return;
    const type = options.type ?? "success";
    const duration = Math.max(1500, options.duration ?? (type === "danger" ? 6000 : 4500));
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    setItems((current) => {
      // Avoid stacking the same message repeatedly while it is still visible.
      if (current.some((item) => item.message === cleanMessage && item.type === type)) return current;
      return [...current, { id, message: cleanMessage, type, duration }].slice(-4);
    });
  }, []);

  const value = useMemo(() => ({ notify, dismiss, clear }), [notify, dismiss, clear]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="app-toast-region" role="region" aria-label="Notifications" aria-relevant="additions" aria-atomic="false">
        {items.map((item) => (
          <Toast key={item.id} id={item.id} message={item.message} type={item.type} duration={item.duration} onDismiss={() => dismiss(item.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useNotifications must be used within a ToastProvider.");
  return context;
}
