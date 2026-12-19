import { useEffect, useMemo, useState } from "react";
import { useSupabaseQuery } from "../../hooks/useSupabaseQuery";
import { ErrorState, LoadingState } from "../../components/ui/AsyncState";
import { Link, useNavigate } from "react-router-dom";
import { getSupabaseClient } from "../../lib/supabase";
import { usePermissions } from "../../hooks/usePermissions";
import { queryKeys } from "../../lib/query/queryKeys";
import { MobileDashboard, type DashboardActivityItem, type DashboardAlertItem, type DashboardEventItem } from "../../components/mobile/MobileDashboard";

type DashboardData = {
  schools: number; students: number; available: number; rented: number;
  billed: number; paid: number; due: number;
  events: Array<{ id: string; title: string; event_date: string }>;
  academicYearLabel: string;
  activity: Array<{ id: string; action: string; entity_type: string; occurred_at: string }>;
};
const emptyData: DashboardData = { schools: 0, students: 0, available: 0, rented: 0, billed: 0, paid: 0, due: 0, events: [], academicYearLabel: "Academic year not set", activity: [] };
const money = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(value);
const number = (value: number) => new Intl.NumberFormat("en-PH").format(value);
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export function Dashboard() {
  const navigate = useNavigate();
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const canOperate = hasPermission("operations.read") || hasPermission("operations.manage") || hasPermission("system.manage_configuration");
  const canFinance = hasPermission("finance.read") || hasPermission("finance.manage");
  const canAudit = hasPermission("audit.read");
  const canManageCalendar = hasPermission("calendar.manage");
  const [userName, setUserName] = useState("there");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let active = true;
    const loadName = async () => {
      const db = getSupabaseClient();
      const { data: auth } = await db.auth.getUser();
      if (!auth.user) return;
      const { data } = await db.from("profiles").select("display_name,username").eq("id", auth.user.id).maybeSingle();
      if (!active) return;
      const name = data?.display_name?.trim() || data?.username?.trim() || auth.user.user_metadata?.full_name || auth.user.email?.split("@")[0] || "there";
      setUserName(String(name).split(/\s+/)[0]);
    };
    void loadName();
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const { data = emptyData, isPending: loading, error, refetch, isFetching } = useSupabaseQuery<DashboardData>(
    queryKeys.dashboard.forAccess(canOperate, canFinance, canAudit),
    async (): Promise<DashboardData> => {
      const db = getSupabaseClient();
      const today = localDateKey(new Date());
      const [aggregateResult, events, academicYear, activity] = await Promise.all([
        db.rpc("scag_dashboard_aggregates", { p_include_operations: canOperate, p_include_finance: canFinance }),
        canOperate ? db.from("calendar_events").select("id,title,event_date").gte("event_date", today).order("event_date", { ascending: true }).limit(20) : Promise.resolve({ data: null, error: null }),
        canOperate ? db.from("academic_years").select("name,year").eq("is_current", true).is("archived_at", null).maybeSingle() : Promise.resolve({ data: null, error: null }),
        canAudit ? db.from("activity_logs").select("id,action,entity_type,occurred_at").order("occurred_at", { ascending: false }).limit(5) : Promise.resolve({ data: null, error: null }),
      ]);
      if (aggregateResult.error) throw aggregateResult.error;
      if (events.error) throw events.error;
      if (academicYear.error) throw academicYear.error;
      if (activity.error) throw activity.error;
      const aggregate = (aggregateResult.data ?? {}) as Record<string, number>;
      return {
        schools: Number(aggregate.schools ?? 0), students: Number(aggregate.students ?? 0),
        available: Number(aggregate.available ?? 0), rented: Number(aggregate.rented ?? 0),
        billed: Number(aggregate.billed ?? 0), paid: Number(aggregate.paid ?? 0), due: Number(aggregate.due ?? 0),
        events: events.data ?? [],
        academicYearLabel: academicYear.data?.name || (academicYear.data?.year ? String(academicYear.data.year) : "Academic year not set"),
        activity: activity.data ?? [],
      };
    },
    { enabled: !permissionsLoading, staleTime: 30_000 },
  );

  const greeting = useMemo(() => now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening", [now]);
  const todayKey = localDateKey(now);
  const todaysEvents = data.events.filter((event) => event.event_date === todayKey);
  const upcomingEvents = data.events.filter((event) => event.event_date > todayKey);
  const metrics = [
    { label: "Registered schools", value: canOperate ? number(data.schools) : "Restricted", hint: canOperate ? `${number(data.students)} active students` : "Operations access required", to: "/schools" },
    { label: "Available inventory", value: canOperate ? number(data.available) : "Restricted", hint: canOperate ? `${number(data.rented)} sets currently rented` : "Operations access required", to: "/inventory" },
    { label: "School balances due", value: canFinance ? money(data.due) : "Restricted", hint: canFinance ? `${money(data.paid)} collected of ${money(data.billed)}` : "Finance access required", to: "/finance" },
  ];
  const shortcuts = [
    { label: "Record payment", description: "Log incoming collections", to: "/finance/payments", icon: "₱", allowed: canFinance },
    { label: "Record expense", description: "Track business spending", to: "/finance/expenses", icon: "↗", allowed: canFinance },
    { label: "Open calendar", description: "View today's and upcoming events", to: "/calendar", icon: "▦", allowed: canOperate },
    { label: "Salary advances", description: "Record released employee advances", to: "/salary-advances", icon: "＋", allowed: canFinance },
  ].filter((item) => item.allowed);

  const renderEvents = (events: DashboardData["events"], empty: string) => events.length ? <ul className="dashboard-list">{events.map((event) => <li key={event.id}><span className="dashboard-date">{new Date(`${event.event_date}T12:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}</span><div><strong>{event.title}</strong><small>{new Date(`${event.event_date}T12:00:00`).toLocaleDateString("en-PH", { weekday: "long", year: "numeric" })}</small></div></li>)}</ul> : <div className="empty-state">{empty}</div>;
  const mobileEvents: DashboardEventItem[] = data.events.slice(0, 3).map((event) => {
    const eventDate = new Date(`${event.event_date}T12:00:00`);
    const days = Math.round((eventDate.getTime() - new Date(`${todayKey}T12:00:00`).getTime()) / 86_400_000);
    return { id: event.id, title: event.title, dateLabel: eventDate.toLocaleDateString("en-PH", { month: "short", day: "numeric" }), statusLabel: days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days` };
  });
  const mobileActivity: DashboardActivityItem[] = data.activity.map((item) => ({
    id: String(item.id),
    summary: `${item.action.replaceAll("_", " ")} · ${item.entity_type.replaceAll("_", " ")}`,
    timeAgo: relativeTime(item.occurred_at),
  }));
  const mobileAlerts: DashboardAlertItem[] = [];

  return (
    <>
    <div className="scag-mobile-dashboard-wrap">
      <MobileDashboard
        userGreetingName={userName}
        canReadFinance={canFinance}
        hasPermission={hasPermission}
        metrics={{
          academicYearLabel: data.academicYearLabel,
          expectedRevenue: canFinance ? money(data.billed) : undefined,
          collectedPayments: canFinance ? money(data.paid) : undefined,
          outstandingReceivables: canFinance ? money(data.due) : undefined,
          registeredSchools: data.schools,
          registeredStudents: data.students,
          upcomingEventsCount: data.events.length,
          availableInventory: data.available,
        }}
        upcomingEvents={mobileEvents}
        alerts={mobileAlerts}
        recentActivity={mobileActivity}
        onNavigate={(nextPage) => navigate(nextPage === "dashboard" ? "/dashboard" : `/${nextPage}`)}
        onRefresh={async () => { await refetch(); }}
      />
      {error && <ErrorState title="Some dashboard data could not be loaded" message={error instanceof Error ? error.message : "Check your access and connection."} onRetry={() => void refetch()} retrying={isFetching} />}
    </div>
    <div className="scag-desktop-dashboard page-container dashboard-page dashboard-redesign">
      <header className="dashboard-hero">
        <div className="dashboard-hero__copy">
          <span className="dashboard-hero__eyebrow">SERRANO’S CAP &amp; GOWN · BUSINESS OVERVIEW</span>
          <h1>{greeting}, {userName}!</h1>
          <p>Here’s what’s happening with your operations today.</p>
        </div>
        <div className="dashboard-hero__actions">
          <span className="dashboard-today">{now.toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
          <button className="secondary-button" type="button" onClick={() => void refetch()} disabled={loading}>{loading ? "Refreshing…" : "↻ Refresh"}</button>
        </div>
      </header>
      {error && <ErrorState title="Some dashboard data could not be loaded" message={error instanceof Error ? error.message : "Check your access and connection."} onRetry={() => void refetch()} retrying={isFetching} className="dashboard-load-error" />}
      <section className="dashboard-shortcuts" aria-label="Quick actions">
        <div className="dashboard-section-heading"><div><span className="eyebrow">QUICK ACTIONS</span><h2>Where would you like to go?</h2></div></div>
        <div className="dashboard-shortcut-grid">{shortcuts.map((item) => <Link className="dashboard-shortcut" to={item.to} key={item.to}><span className="dashboard-shortcut__icon" aria-hidden="true">{item.icon}</span><span className="dashboard-shortcut__text"><strong>{item.label}</strong><small>{item.description}</small></span><span className="dashboard-shortcut__arrow" aria-hidden="true">↗</span></Link>)}</div>
      </section>
      <section className="dashboard-metrics-section" aria-label="Business metrics">
        <div className="dashboard-section-heading"><div><span className="eyebrow">AT A GLANCE</span><h2>Business snapshot</h2></div></div>
        <div className="metric-grid dashboard-metric-grid">{metrics.map((metric, index) => <Link className={`metric-card dashboard-metric dashboard-metric--${index + 1}`} to={metric.to} key={metric.label}><p>{metric.label}</p><strong>{loading ? "—" : metric.value}</strong><span>{metric.hint}</span></Link>)}</div>
      </section>
      <section className="dashboard-finance-strip" aria-label="Financial summary">
        <div><span>Total rental charges</span><strong>{loading ? "—" : canFinance ? money(data.billed) : "Restricted"}</strong></div>
        <div><span>Payments received</span><strong>{loading ? "—" : canFinance ? money(data.paid) : "Restricted"}</strong></div>
        <div><span>Still outstanding</span><strong>{loading ? "—" : canFinance ? money(data.due) : "Restricted"}</strong></div>
      </section>
      <section className="content-grid dashboard-lower-grid dashboard-calendar-grid">
        <article className="panel dashboard-feed-panel"><div className="panel-heading"><div><span className="eyebrow">ON THE CALENDAR</span><h2>Today’s events</h2></div><Link to="/calendar">View calendar ↗</Link></div>
          {loading ? <LoadingState label="Loading today's events…" rows={2} /> : !canOperate ? <div className="empty-state">Operations access is required to view calendar activities.</div> : renderEvents(todaysEvents, "No events scheduled for today.")}
        </article>
        <article className="panel dashboard-feed-panel"><div className="panel-heading"><div><span className="eyebrow">PLAN AHEAD</span><h2>Upcoming activities</h2></div><Link to="/calendar">View all ↗</Link></div>
          {loading ? <LoadingState label="Loading upcoming activities…" rows={2} /> : !canOperate ? <div className="empty-state">Operations access is required to view calendar activities.</div> : renderEvents(upcomingEvents.slice(0, 6), "No upcoming activities scheduled.")}
        </article>
      </section>
    </div>
    </>
  );
}

function relativeTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
