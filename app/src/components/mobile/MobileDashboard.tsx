import type { Page } from "../../types/navigation";
import type { PermissionCode } from "../../types/permissions";
import { useMemo, useState } from "react";
import { navigation } from "../../types/navigation";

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
  todayEvents: DashboardEventItem[];
  upcomingEvents: DashboardEventItem[];
  alerts: DashboardAlertItem[];
  onNavigate: (page: Page | string) => void;
}

export function MobileDashboard({
  userGreetingName,
  canReadFinance,
  hasPermission,
  metrics,
  todayEvents,
  upcomingEvents,
  alerts,
  onNavigate,
}: MobileDashboardProps) {
  const canOpenFinance = hasPermission("finance.read");
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const pagePermission: Partial<Record<Page, PermissionCode>> = {
    schools: "operations.read", students: "operations.read", inventory: "operations.read",
    calendar: "calendar.manage", reports: "reports.read", finance: "finance.read",
    employees: "finance.read", "salary-setup": "finance.read", payroll: "finance.read",
    "salary-advances": "finance.read", users: "system.manage_users", activity: "audit.read",
  };
  const visiblePages = useMemo(() => navigation.filter((item) => {
    if (item.id === "dashboard") return true;
    const required = pagePermission[item.id];
    return !required || hasPermission(required);
  }), [hasPermission]);
  const searchResults = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return [];
    return visiblePages.filter((item) => `${item.label} ${item.group ?? ""}`.toLocaleLowerCase().includes(term)).slice(0, 6);
  }, [search, visiblePages]);

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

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
      </header>



      <section className="scag-mobile-search-section" aria-label="Search system pages">
        <label className="scag-mobile-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 140)}
            placeholder="Search anything..."
            aria-label="Search available system pages"
            aria-expanded={Boolean(search.trim() && searchFocused)}
          />
          {search && <button type="button" aria-label="Clear search" onMouseDown={(event) => event.preventDefault()} onClick={() => setSearch("")}>×</button>}
        </label>
        {search.trim() && searchFocused && (
          <div className="scag-mobile-search-results" role="listbox" aria-label="Search results">
            {searchResults.length ? searchResults.map((item) => (
              <button key={item.id} type="button" role="option" onMouseDown={(event) => event.preventDefault()} onClick={() => { onNavigate(item.id); setSearch(""); setSearchFocused(false); }}>
                <span>{item.label}</span><span aria-hidden="true">›</span>
              </button>
            )) : <div className="scag-mobile-search-empty">No pages found for “{search.trim()}”.</div>}
          </div>
        )}
      </section>

      <section className="scag-mobile-quick-section" aria-label="Quick actions">
        <div className="scag-mobile-section-label">QUICK ACTIONS</div>
        <div className="scag-mobile-quick-actions">
          {[
            { label: "Payment", fullLabel: "Record Payment", icon: "₱", to: "/finance/payments", allowed: canOpenFinance },
            { label: "Expense", fullLabel: "Record Expense", icon: "↗", to: "/finance/expenses", allowed: canOpenFinance },
            { label: "Calendar", fullLabel: "Open Calendar", icon: "▦", to: "/calendar", allowed: hasPermission("calendar.manage") },
            { label: "Advances", fullLabel: "Salary Advances", icon: "＋", to: "/salary-advances", allowed: canOpenFinance },
          ].filter((action) => action.allowed).map((action) => (
            <button key={action.fullLabel} type="button" className="scag-mobile-quick-action" aria-label={action.fullLabel} onClick={() => onNavigate(action.to)}>
              <span className="scag-mobile-quick-action__icon" aria-hidden="true">{action.icon}</span>
              <span className="scag-mobile-quick-action__label">{action.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="scag-mobile-card" aria-label="Events today">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <strong>Events Today</strong>
          <button
            type="button"
            onClick={() => onNavigate("calendar")}
            style={{ background: "none", border: "none", color: "var(--brand-primary, #6d28d9)", fontWeight: 600, cursor: "pointer" }}
          >
            View calendar
          </button>
        </div>
        {todayEvents.length === 0 ? (
          <div style={{ fontSize: "0.85rem", opacity: 0.7 }}>No events scheduled for today.</div>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {todayEvents.map((ev) => (
              <li key={ev.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.88rem" }}>
                <span>{ev.title}</span>
                <span style={{ whiteSpace: "nowrap", opacity: 0.75 }}>{ev.statusLabel}</span>
              </li>
            ))}
          </ul>
        )}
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