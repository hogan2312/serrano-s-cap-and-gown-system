import { useMemo } from "react";
import { useSupabaseQuery } from "../../hooks/useSupabaseQuery";
import { ErrorState, LoadingState } from "../../components/ui/AsyncState";
import { Link } from "react-router-dom";
import { getSupabaseClient } from "../../lib/supabase";
import { usePermissions } from "../../hooks/usePermissions";
import { queryKeys } from "../../lib/query/queryKeys";

type DashboardData = {
  schools: number;
  students: number;
  available: number;
  rented: number;
  outstanding: number;
  billed: number;
  paid: number;
  due: number;
  events: Array<{ id: string; title: string; event_date: string }>;
  activity: Array<{ id: number; action: string; entity_type: string; occurred_at: string }>;
};

const emptyData: DashboardData = { schools: 0, students: 0, available: 0, rented: 0, outstanding: 0, billed: 0, paid: 0, due: 0, events: [], activity: [] };
const money = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(value);
const number = (value: number) => new Intl.NumberFormat("en-PH").format(value);

export function Dashboard() {
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const canOperate = hasPermission("operations.read") || hasPermission("operations.manage") || hasPermission("system.manage_configuration");
  const canFinance = hasPermission("finance.read") || hasPermission("finance.manage");
  const canAudit = hasPermission("audit.read");
  const { data = emptyData, isPending: loading, error, refetch, isFetching } = useSupabaseQuery<DashboardData>(
    queryKeys.dashboard.forAccess(canOperate, canFinance, canAudit),
    async (): Promise<DashboardData> => {
      const db = getSupabaseClient();
      const [aggregateResult, events, activity] = await Promise.all([
        db.rpc("scag_dashboard_aggregates", { p_include_operations: canOperate, p_include_finance: canFinance }),
        canOperate ? db.from("calendar_events").select("id,title,event_date").gte("event_date", new Date().toISOString().slice(0, 10)).order("event_date", { ascending: true }).limit(6) : Promise.resolve({ data: null, error: null }),
        canAudit ? db.from("activity_logs").select("id,action,entity_type,occurred_at").order("occurred_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
      ]);
      if (aggregateResult.error) throw aggregateResult.error;
      if (events.error) throw events.error;
      if (activity.error) throw activity.error;
      const aggregate = (aggregateResult.data ?? {}) as Record<string, number>;
      return {
        schools: Number(aggregate.schools ?? 0),
        students: Number(aggregate.students ?? 0),
        available: Number(aggregate.available ?? 0),
        rented: Number(aggregate.rented ?? 0),
        outstanding: Number(aggregate.outstanding ?? 0),
        billed: Number(aggregate.billed ?? 0),
        paid: Number(aggregate.paid ?? 0),
        due: Number(aggregate.due ?? 0),
        events: events.data ?? [],
        activity: activity.data ?? [],
      };
    },
    { enabled: !permissionsLoading, staleTime: 30_000 },
  );
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  }, []);

  const metrics = [
    { label: "Registered schools", value: canOperate ? number(data.schools) : "Restricted", hint: canOperate ? `${number(data.students)} active students` : "Operations access required", to: "/schools" },
    { label: "Available inventory", value: canOperate ? number(data.available) : "Restricted", hint: canOperate ? `${number(data.rented)} sets currently rented` : "Operations access required", to: "/inventory" },
    { label: "Outstanding rental sets", value: canOperate ? number(data.outstanding) : "Restricted", hint: canOperate ? "Distributed less returned" : "Operations access required", to: "/rentals" },
    { label: "School balances due", value: canFinance ? money(data.due) : "Restricted", hint: canFinance ? `${money(data.paid)} collected of ${money(data.billed)}` : "Finance access required", to: "/finance" },
  ];

  const shortcuts = [
    { label: "Record payment", description: "Log incoming collections", to: "/finance/payments", icon: "₱", allowed: canFinance },
    { label: "Record expense", description: "Track business spending", to: "/finance/expenses", icon: "↗", allowed: canFinance },
    { label: "Open calendar", description: "View upcoming school events", to: "/calendar", icon: "▦", allowed: canOperate },
    { label: "Salary advances", description: "Record released employee advances", to: "/salary-advances", icon: "＋", allowed: canFinance },
  ].filter((item) => item.allowed);

  return (
    <div className="page-container dashboard-page dashboard-redesign">
      <header className="dashboard-hero">
        <div className="dashboard-hero__copy">
          <span className="dashboard-hero__eyebrow">SERRANO’S CAP & GOWN · BUSINESS OVERVIEW</span>
          <h1>{greeting}, welcome back.</h1>
          <p>Your operations, finances, and upcoming school activities at a glance.</p>
        </div>
        <div className="dashboard-hero__actions">
          <span className="dashboard-today">{new Date().toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
          <button className="secondary-button" type="button" onClick={() => void refetch()} disabled={loading}>{loading ? "Refreshing…" : "↻ Refresh"}</button>
        </div>
      </header>
      {error && <ErrorState title="Some dashboard data could not be loaded" message={error instanceof Error ? error.message : "Check your access and connection."} onRetry={() => void refetch()} retrying={isFetching} className="dashboard-load-error" />}

      <section className="dashboard-shortcuts" aria-label="Quick actions">
        <div className="dashboard-section-heading"><div><span className="eyebrow">QUICK ACTIONS</span><h2>Where would you like to go?</h2></div></div>
        <div className="dashboard-shortcut-grid">
          {shortcuts.map((item) => <Link className="dashboard-shortcut" to={item.to} key={item.to}>
            <span className="dashboard-shortcut__icon" aria-hidden="true">{item.icon}</span>
            <span className="dashboard-shortcut__text"><strong>{item.label}</strong><small>{item.description}</small></span>
            <span className="dashboard-shortcut__arrow" aria-hidden="true">↗</span>
          </Link>)}
        </div>
      </section>

      <section className="dashboard-metrics-section" aria-label="Business metrics">
        <div className="dashboard-section-heading"><div><span className="eyebrow">AT A GLANCE</span><h2>Business snapshot</h2></div></div>
        <div className="metric-grid dashboard-metric-grid">
          {metrics.map((metric, index) => <Link className={`metric-card dashboard-metric dashboard-metric--${index + 1}`} to={metric.to} key={metric.label}><p>{metric.label}</p><strong>{loading ? "—" : metric.value}</strong><span>{metric.hint}</span></Link>)}
        </div>
      </section>

      <section className="dashboard-finance-strip" aria-label="Financial summary">
        <div><span>Total rental charges</span><strong>{loading ? "—" : canFinance ? money(data.billed) : "Restricted"}</strong></div>
        <div><span>Payments received</span><strong>{loading ? "—" : canFinance ? money(data.paid) : "Restricted"}</strong></div>
        <div><span>Still outstanding</span><strong>{loading ? "—" : canFinance ? money(data.due) : "Restricted"}</strong></div>
      </section>

      <section className="content-grid dashboard-lower-grid">
        <article className="panel dashboard-feed-panel"><div className="panel-heading"><div><span className="eyebrow">WHAT’S NEXT</span><h2>Upcoming activities</h2></div><Link to="/calendar">View calendar <span aria-hidden="true">↗</span></Link></div>
          {loading ? <LoadingState label="Loading upcoming activities…" rows={2} /> : !canOperate ? <div className="empty-state">Operations access is required to view calendar activities.</div> : data.events.length ? <ul className="dashboard-list">{data.events.map((event) => <li key={event.id}><span className="dashboard-date">{new Date(`${event.event_date}T12:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}</span><div><strong>{event.title}</strong><small>{new Date(`${event.event_date}T12:00:00`).toLocaleDateString("en-PH", { year: "numeric" })}</small></div></li>)}</ul> : <div className="empty-state">No upcoming calendar events. Create a graduation or related activity to see it here.</div>}
        </article>
        <article className="panel dashboard-feed-panel"><div className="panel-heading"><div><span className="eyebrow">LATEST UPDATES</span><h2>Recent activity</h2></div><Link to="/activity">View logs <span aria-hidden="true">↗</span></Link></div>
          {loading ? <LoadingState label="Loading recent activity…" rows={2} /> : !hasPermission("audit.read") ? <div className="empty-state">Audit access is required to view recent activity.</div> : data.activity.length ? <ul className="dashboard-list">{data.activity.map((item) => <li key={item.id}><span className="dashboard-activity-dot" aria-hidden="true"/><div><strong>{item.action.replaceAll("_", " ")}</strong><small>{item.entity_type} · {new Date(item.occurred_at).toLocaleString("en-PH")}</small></div></li>)}</ul> : <div className="empty-state">No activity has been recorded yet.</div>}
        </article>
      </section>
    </div>
  );
}
