import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabaseClient } from "../../lib/supabase";
import { usePermissions } from "../../hooks/usePermissions";

type DashboardData = {
  schools: number;
  students: number;
  available: number;
  rented: number;
  outstanding: number;
  billed: number;
  paid: number;
  due: number;
  events: Array<{ id: string; title: string; starts_at: string; status: string }>;
  activity: Array<{ id: number; action: string; entity_type: string; occurred_at: string }>;
};

const emptyData: DashboardData = { schools: 0, students: 0, available: 0, rented: 0, outstanding: 0, billed: 0, paid: 0, due: 0, events: [], activity: [] };
const money = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(value);
const number = (value: number) => new Intl.NumberFormat("en-PH").format(value);

export function Dashboard() {
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const [data, setData] = useState<DashboardData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  }, []);

  const load = useCallback(async () => {
    if (permissionsLoading) return;
    setLoading(true);
    setError("");
    const db = getSupabaseClient();
    try {
      const canOperate = hasPermission("operations.read") || hasPermission("operations.manage") || hasPermission("system.manage_configuration");
      const canFinance = hasPermission("finance.read") || hasPermission("finance.manage");
      const canAudit = hasPermission("audit.read");
      const [schools, students, inventory, rentals, distributions, returns, payments, events, activity] = await Promise.all([
        canOperate ? db.from("schools").select("id", { count: "exact", head: true }).is("archived_at", null) : Promise.resolve({ data: null, count: null, error: null }),
        canOperate ? db.from("school_students").select("id", { count: "exact", head: true }).is("archived_at", null) : Promise.resolve({ data: null, count: null, error: null }),
        canOperate ? db.from("inventory_items").select("available_quantity,rented_quantity").is("archived_at", null) : Promise.resolve({ data: null, count: null, error: null }),
        canFinance ? db.from("rentals").select("id,total_charge") : Promise.resolve({ data: null, count: null, error: null }),
        canOperate ? db.from("distributions").select("id,total_sets") : Promise.resolve({ data: null, count: null, error: null }),
        canOperate ? db.from("returns").select("distribution_id,returned_sets") : Promise.resolve({ data: null, count: null, error: null }),
        canFinance ? db.from("payments").select("rental_id,amount") : Promise.resolve({ data: null, count: null, error: null }),
        canOperate ? db.from("calendar_events").select("id,title,starts_at,status").gte("starts_at", new Date().toISOString()).order("starts_at", { ascending: true }).limit(6) : Promise.resolve({ data: null, count: null, error: null }),
        canAudit ? db.from("activity_logs").select("id,action,entity_type,occurred_at").order("occurred_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, count: null, error: null }),
      ]);
      const results = [schools, students, inventory, rentals, distributions, returns, payments, events, activity];
      const failed = results.find((result) => result.error);
      if (failed?.error) throw failed.error;
      const inventoryRows = inventory.data ?? [];
      const rentalRows = rentals.data ?? [];
      const distributionRows = distributions.data ?? [];
      const returnedByDistribution = new Map<string, number>();
      for (const row of returns.data ?? []) returnedByDistribution.set(row.distribution_id, (returnedByDistribution.get(row.distribution_id) ?? 0) + Number(row.returned_sets));
      const outstanding = distributionRows.reduce((sum, row) => sum + Math.max(0, Number(row.total_sets) - (returnedByDistribution.get(row.id) ?? 0)), 0);
      const billed = rentalRows.reduce((sum, row) => sum + Number(row.total_charge ?? 0), 0);
      const paid = (payments.data ?? []).reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
      setData({
        schools: schools.count ?? 0,
        students: students.count ?? 0,
        available: inventoryRows.reduce((sum, row) => sum + Number(row.available_quantity ?? 0), 0),
        rented: inventoryRows.reduce((sum, row) => sum + Number(row.rented_quantity ?? 0), 0),
        outstanding,
        billed,
        paid,
        due: Math.max(0, billed - paid),
        events: events.data ?? [],
        activity: activity.data ?? [],
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Dashboard data could not be loaded. Check your access and connection.");
    } finally {
      setLoading(false);
    }
  }, [hasPermission, permissionsLoading]);

  useEffect(() => { if (!permissionsLoading) void load(); }, [load, permissionsLoading]);

  const canOperate = hasPermission("operations.read") || hasPermission("operations.manage") || hasPermission("system.manage_configuration");
  const canFinance = hasPermission("finance.read") || hasPermission("finance.manage");
  const metrics = [
    { label: "Registered schools", value: canOperate ? number(data.schools) : "Restricted", hint: canOperate ? `${number(data.students)} active students` : "Operations access required", to: "/schools" },
    { label: "Available inventory", value: canOperate ? number(data.available) : "Restricted", hint: canOperate ? `${number(data.rented)} sets currently rented` : "Operations access required", to: "/inventory" },
    { label: "Outstanding rental sets", value: canOperate ? number(data.outstanding) : "Restricted", hint: canOperate ? "Distributed less returned" : "Operations access required", to: "/rentals" },
    { label: "School balances due", value: canFinance ? money(data.due) : "Restricted", hint: canFinance ? `${money(data.paid)} collected of ${money(data.billed)}` : "Finance access required", to: "/finance" },
  ];

  return (
    <div className="page-container dashboard-page">
      <header className="page-heading">
        <div><p className="eyebrow">Business overview</p><h1>{greeting}</h1><p className="muted">Here’s the current operating picture for Serrano’s Cap and Gown.</p></div>
        <button className="secondary-button" type="button" onClick={() => void load()} disabled={loading}>{loading ? "Refreshing…" : "Refresh data"}</button>
      </header>
      {error && <div className="dashboard-alert" role="alert"><strong>Some dashboard data could not be loaded.</strong><span>{error}</span><button type="button" onClick={() => void load()}>Try again</button></div>}
      <section className="metric-grid" aria-label="Business metrics">
        {metrics.map((metric) => <Link className="metric-card dashboard-metric" to={metric.to} key={metric.label}><p>{metric.label}</p><strong>{loading ? "—" : metric.value}</strong><span>{metric.hint}</span></Link>)}
      </section>
      <section className="dashboard-finance-strip" aria-label="Financial summary">
        <div><span>Total rental charges</span><strong>{loading ? "—" : canFinance ? money(data.billed) : "Restricted"}</strong></div>
        <div><span>Payments received</span><strong>{loading ? "—" : canFinance ? money(data.paid) : "Restricted"}</strong></div>
        <div><span>Still outstanding</span><strong>{loading ? "—" : canFinance ? money(data.due) : "Restricted"}</strong></div>
      </section>
      <section className="content-grid dashboard-lower-grid">
        <article className="panel"><div className="panel-heading"><h2>Upcoming activities</h2><Link to="/calendar">Open calendar</Link></div>
          {loading ? <p className="dashboard-muted">Loading events…</p> : !canOperate ? <div className="empty-state">Operations access is required to view calendar activities.</div> : data.events.length ? <ul className="dashboard-list">{data.events.map((event) => <li key={event.id}><span className="dashboard-date">{new Date(event.starts_at).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}</span><div><strong>{event.title}</strong><small>{new Date(event.starts_at).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })} · {event.status}</small></div></li>)}</ul> : <div className="empty-state">No upcoming calendar events. Create a graduation or related activity to see it here.</div>}
        </article>
        <article className="panel"><div className="panel-heading"><h2>Recent activity</h2><Link to="/activity">View activity logs</Link></div>
          {loading ? <p className="dashboard-muted">Loading activity…</p> : !hasPermission("audit.read") ? <div className="empty-state">Audit access is required to view recent activity.</div> : data.activity.length ? <ul className="dashboard-list">{data.activity.map((item) => <li key={item.id}><span className="dashboard-activity-dot" aria-hidden="true"/><div><strong>{item.action.replaceAll("_", " ")}</strong><small>{item.entity_type} · {new Date(item.occurred_at).toLocaleString("en-PH")}</small></div></li>)}</ul> : <div className="empty-state">No activity has been recorded yet.</div>}
        </article>
      </section>
      <section className="dashboard-quick-links"><h2>Quick access</h2><div><Link to="/schools">Manage schools</Link><Link to="/students">Student records</Link><Link to="/inventory">Update inventory</Link><Link to="/reports">View reports</Link></div></section>
    </div>
  );
}
