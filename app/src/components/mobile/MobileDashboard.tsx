import type { Page } from "../../types/navigation";
import type { PermissionCode } from "../../types/permissions";
import { useNotifications } from "../ui/ToastProvider";

export interface DashboardEventItem {
  id: string;
  title: string; // Convention: "School Name -- Event Type"
  dateLabel: string;
  statusLabel: string;
}

export interface DashboardAlertItem {
  id: string;
  label: string;
  targetPage: Page;
  severity: "warning" | "info";
}

export interface DashboardActivityItem {
  id: string;
  summary: string;
  timeAgo: string;
}

export interface MobileDashboardMetrics {
  academicYearLabel: string;
  // Admin / Finance metrics (only rendered when canReadFinance is true)
  expectedRevenue?: string;
  collectedPayments?: string;
  outstandingReceivables?: string;
  expenses?: string;
  // Staff / Operational metrics
  registeredSchools?: number;
  registeredStudents?: number;
  upcomingEventsCount?: number;
  availableInventory?: number;
}

interface MobileDashboardProps {
  userGreetingName: string;
  canReadFinance: boolean;
  hasPermission: (permission: PermissionCode) => boolean;
  metrics: MobileDashboardMetrics;
  upcomingEvents: DashboardEventItem[];
  alerts: DashboardAlertItem[];
  recentActivity: DashboardActivityItem[];
  onNavigate: (page: Page) => void;
  onRefresh?: () => Promise<void> | void;
}

export function MobileDashboard({
  userGreetingName,
  canReadFinance,
  hasPermission,
  metrics,
  upcomingEvents,
  alerts,
  recentActivity,
  onNavigate,
  onRefresh,
}: MobileDashboardProps) {
  const { notify } = useNotifications();

  const canManageOps = hasPermission("operations.manage");
  const canManageCalendar = hasPermission("calendar.manage");

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  const handleRefresh = async () => {
    if (!onRefresh) return;
    await onRefresh();
    notify("Dashboard synced with latest records.", { type: "success" });
  };

  return (
    <div className="scag-mobile-dashboard">
      <header className="scag-mobile-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <div style={{ fontSize: "1.05rem", fontWeight: 700 }}>
            Hello, {userGreetingName}
          </div>
          <div style={{ fontSize: "0.8rem", opacity: 0.75 }}>
            {todayLabel} · {metrics.academicYearLabel}
          </div>
        </div>
        {onRefresh && (
          <button
            type="button"
            className="scag-mobile-chip-btn"
            onClick={() => {
              void handleRefresh();
            }}
          >
            Sync
          </button>
        )}
      </header>

      <section aria-label="Overview">
        <div style={{ fontSize: "0.8rem", fontWeight: 700, marginBottom: 8, opacity: 0.8 }}>
          {canReadFinance ? "BUSINESS OVERVIEW" : "OPERATIONS OVERVIEW"}
        </div>

        {canReadFinance ? (
          <div className="scag-mobile-kpi-grid">
            <KpiCard label="Expected Revenue" value={metrics.expectedRevenue ?? "—"} />
            <KpiCard label="Collected" value={metrics.collectedPayments ?? "—"} />
            <KpiCard label="Receivables" value={metrics.outstandingReceivables ?? "—"} />
            {metrics.expenses !== undefined && <KpiCard label="Expenses" value={metrics.expenses} />}
          </div>
        ) : (
          <div className="scag-mobile-kpi-grid">
            <KpiCard label="Schools" value={String(metrics.registeredSchools ?? 0)} />
            <KpiCard label="Students" value={String(metrics.registeredStudents ?? 0)} />
            <KpiCard label="Upcoming Events" value={String(metrics.upcomingEventsCount ?? 0)} />
            <KpiCard label="Available Inventory" value={String(metrics.availableInventory ?? 0)} />
          </div>
        )}
      </section>

      <section aria-label="Quick actions">
        <div style={{ fontSize: "0.8rem", fontWeight: 700, marginBottom: 8, opacity: 0.8 }}>
          QUICK ACTIONS
        </div>
        <div className="scag-mobile-quick-actions">
          {canManageOps && (
            <>
              <button
                type="button"
                className="scag-mobile-chip-btn is-primary"
                onClick={() => onNavigate("students")}
              >
                + Student
              </button>
              <button
                type="button"
                className="scag-mobile-chip-btn"
                onClick={() => onNavigate("schools")}
              >
                + School
              </button>
            </>
          )}
          {hasPermission("operations.read") || hasPermission("operations.manage") ? (
            <button
              type="button"
              className="scag-mobile-chip-btn"
              onClick={() => onNavigate("calendar")}
            >
              Calendar
            </button>
          ) : null}
          {canManageCalendar && (
            <button
              type="button"
              className="scag-mobile-chip-btn"
              onClick={() => onNavigate("calendar")}
            >
              + Event
            </button>
          )}
          {(hasPermission("operations.read") || hasPermission("operations.manage")) && (
            <button
              type="button"
              className="scag-mobile-chip-btn"
              onClick={() => onNavigate("inventory")}
            >
              Inventory
            </button>
          )}
        </div>
      </section>

      <section className="scag-mobile-card" aria-label="Upcoming events">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <strong>Upcoming Events</strong>
          <button
            type="button"
            onClick={() => onNavigate("calendar")}
            style={{ background: "none", border: "none", color: "var(--brand-primary, #6d28d9)", fontWeight: 600, cursor: "pointer" }}
          >
            See all
          </button>
        </div>
        {upcomingEvents.length === 0 ? (
          <div style={{ fontSize: "0.85rem", opacity: 0.7 }}>No upcoming events scheduled.</div>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {upcomingEvents.slice(0, 3).map((ev) => (
              <li key={ev.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.88rem" }}>
                <span>{ev.title}</span>
                <span style={{ whiteSpace: "nowrap", opacity: 0.75 }}>
                  {ev.dateLabel} · {ev.statusLabel}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {alerts.length > 0 && <section className="scag-mobile-card" aria-label="Needs attention">
        <strong style={{ display: "block", marginBottom: 8 }}>Needs Attention</strong>
        {alerts.length === 0 ? (
          <div style={{ fontSize: "0.85rem", opacity: 0.7 }}>Everything looks clear right now.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {alerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                onClick={() => onNavigate(alert.targetPage)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  width: "100%",
                  minHeight: 44,
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "1px solid var(--border-subtle, #e5e7eb)",
                  background: alert.severity === "warning" ? "#fffbeb" : "transparent",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <span style={{ fontSize: "0.88rem", fontWeight: 500 }}>{alert.label}</span>
                <span aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        )}
      </section>}

      {recentActivity.length > 0 && <section className="scag-mobile-card" aria-label="Recent activity">
        <strong style={{ display: "block", marginBottom: 8 }}>Recent Activity</strong>
        {recentActivity.length === 0 ? (
          <div style={{ fontSize: "0.85rem", opacity: 0.7 }}>No recent activity to display.</div>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            {recentActivity.slice(0, 5).map((item) => (
              <li key={item.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.85rem" }}>
                <span>{item.summary}</span>
                <span style={{ whiteSpace: "nowrap", opacity: 0.65 }}>{item.timeAgo}</span>
              </li>
            ))}
          </ul>
        )}
      </section>}
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="scag-mobile-card">
      <div style={{ fontSize: "0.75rem", opacity: 0.72, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: "1.15rem", fontWeight: 700 }}>{value}</div>
    </div>
  );
}