/** App-wide toast messages. Works from any component, including ones outside the signed-in shell. */
export type ToastType = "success" | "danger" | "info" | "warning";
export type ToastAction = { label: string; onClick: () => void; primary?: boolean };
export type ToastOptions = {
  type?: ToastType;
  title?: string;
  /** Milliseconds; 0 keeps the message until it is dismissed. */
  duration?: number;
  actions?: ToastAction[];
  onDismiss?: () => void;
  /** A later message with the same id replaces this one. */
  id?: string;
};
export type ToastItem = ToastOptions & { id: string; message: string; type: ToastType; duration: number };

let items: ToastItem[] = [];
const listeners = new Set<() => void>();
const publish = (next: ToastItem[]) => { items = next; listeners.forEach((listener) => listener()); };

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const getToasts = () => items;

export function notify(message: string, options: ToastOptions = {}) {
  const text = message.trim();
  if (!text) return;
  const type = options.type ?? "success";
  const duration = options.duration ?? (type === "danger" ? 7000 : 4500);
  const id = options.id ?? `${type}:${text}`;
  // Keep at most four; messages that wait for an answer are never pushed out.
  const others = items.filter((item) => item.id !== id);
  const waiting = others.filter((item) => item.duration === 0);
  const timed = others.filter((item) => item.duration !== 0).slice(-3);
  publish([...waiting, ...timed, { ...options, id, message: text, type, duration }]);
}

export function dismiss(id: string) {
  publish(items.filter((item) => item.id !== id));
}

const api = { notify, dismiss };
export const useNotifications = () => api;
