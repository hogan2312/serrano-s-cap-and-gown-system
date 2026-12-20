import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "../../lib/supabase";

type NotificationRow = { id: string; title: string; message: string; notification_type: string; created_at: string; read_at: string | null };

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const unread = items.filter((item) => !item.read_at).length;

  const loadNotifications = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const client = getSupabaseClient();
      const { data, error: queryError } = await client.from("notifications")
        .select("id,title,message,notification_type,created_at,read_at")
        .order("created_at", { ascending: false }).limit(30);
      if (queryError) throw queryError;
      setItems((data ?? []) as NotificationRow[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load notifications.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void loadNotifications();
    let channel: ReturnType<ReturnType<typeof getSupabaseClient>["channel"]> | null = null;
    let cancelled = false;
    void getSupabaseClient().auth.getUser().then(({ data }) => {
      if (cancelled || !data.user) return;
      const client = getSupabaseClient();
      channel = client.channel(`scag-notifications-${data.user.id}`)
        .on("postgres_changes", {
          event: "*", schema: "public", table: "notifications",
          filter: `user_id=eq.${data.user.id}`,
        }, () => { void loadNotifications(); })
        .subscribe();
    });
    return () => {
      cancelled = true;
      if (channel) void getSupabaseClient().removeChannel(channel);
    };
  }, [loadNotifications]);
  useEffect(() => {
    const openFromMobileMenu = () => {
      setOpen(true);
      void loadNotifications();
    };
    window.addEventListener("scag:open-notifications", openFromMobileMenu);
    return () => window.removeEventListener("scag:open-notifications", openFromMobileMenu);
  }, [loadNotifications]);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  async function markRead(id: string) {
    const previous = items;
    setItems((current) => current.map((item) => item.id === id ? { ...item, read_at: new Date().toISOString() } : item));
    const { error: updateError } = await getSupabaseClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
    if (updateError) { setItems(previous); setError(updateError.message); }
  }

  async function markAllRead() {
    const now = new Date().toISOString();
    const previous = items;
    setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? now })));
    const { error: updateError } = await getSupabaseClient().from("notifications").update({ read_at: now }).is("read_at", null);
    if (updateError) { setItems(previous); setError(updateError.message); }
  }

  return <div className="notification-center" ref={rootRef}>
    <button className="notification-trigger" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open} onClick={() => { setOpen((value) => !value); if (!open) void loadNotifications(); }}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>{unread > 0 && <span className="notification-count">{unread > 99 ? "99+" : unread}</span>}
    </button>
    {open && <section className="notification-panel" aria-label="Notifications">
      <header className="notification-panel__header"><div><strong>Notifications</strong><span>{unread ? `${unread} unread` : "You're all caught up"}</span></div><div className="notification-panel__actions"><button onClick={() => void loadNotifications()} aria-label="Refresh notifications">↻</button>{unread > 0 && <button onClick={() => void markAllRead()}>Mark all read</button>}</div></header>
      {error && <p className="notification-error">{error}{error.toLowerCase().includes("notifications") ? " Apply the included SQL migration if you haven't already." : ""}</p>}
      {loading ? <p className="notification-empty">Loading notifications…</p> : items.length === 0 ? <p className="notification-empty">No notifications yet.</p> : <div className="notification-list">{items.map((item) => <button key={item.id} className={`notification-item${item.read_at ? " is-read" : " is-unread"}`} onClick={() => { if (!item.read_at) void markRead(item.id); }}><span className={`notification-dot notification-dot--${item.notification_type}`} /><span className="notification-item__content"><strong>{item.title}</strong><span>{item.message}</span><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time></span></button>)}</div>}
    </section>}
  </div>;
}
