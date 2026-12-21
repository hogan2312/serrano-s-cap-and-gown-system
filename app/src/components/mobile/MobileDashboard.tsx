import type { Page } from "../../types/navigation";
import type { PermissionCode } from "../../types/permissions";
import { useMemo, useState } from "react";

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
  onNavigate: (page: Page) => void;
  onQuickAction: (action: "payment" | "expense" | "calendar" | "salary-advance") => void;
}

type MobileSearchItem = {
  label: string;
  page: Page;
  permission?: PermissionCode;
  keywords: string[];
};

// Only include destinations exposed through the mobile bottom navigation,
// mobile More menu, or the mobile homepage quick actions.
const MOBILE_SEARCH_ITEMS: MobileSearchItem[] = [
  { label: "Dashboard", page: "dashboard", keywords: ["home", "overview", "main"] },
  { label: "Schools", page: "schools", permission: "operations.read", keywords: ["school", "campus", "academic year", "years", "sections"] },
  { label: "Students", page: "students", permission: "operations.read", keywords: ["student", "pupil", "learner", "registration", "enrollment", "labels"] },
  { label: "Finance", page: "finance", permission: "finance.read", keywords: ["payment", "payments", "collection", "collections", "expense", "expenses", "receivable", "billing", "money"] },
  { label: "Calendar", page: "calendar", permission: "calendar.manage", keywords: ["event", "events", "schedule", "dates", "activities"] },
  { label: "Inventory", page: "inventory", permission: "operations.read", keywords: ["stock", "stocks", "supplies", "materials", "cap", "gown"] },
  { label: "Reports", page: "reports", permission: "reports.read", keywords: ["report", "summary", "analytics", "export"] },
  { label: "Employees", page: "employees", permission: "finance.read", keywords: ["employee", "staff", "personnel", "hr", "human resources"] },
  { label: "Payroll Settlements", page: "payroll", permission: "finance.read", keywords: ["payroll", "salary", "salaries", "settlement", "wages"] },
  { label: "Salary Advances", page: "salary-advances", permission: "finance.read", keywords: ["advance", "advances", "cash advance", "employee loan"] },
  { label: "User Management", page: "users", permission: "system.manage_users", keywords: ["user", "users", "account", "accounts", "permissions", "roles"] },
  { label: "Activity Logs", page: "activity", permission: "audit.read", keywords: ["activity", "logs", "history", "audit", "changes"] },
];

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}

function scoreSearchMatch(query: string, item: MobileSearchItem): number {
  const q = normalizeSearch(query);
  const terms = normalizeSearch([item.label, ...item.keywords].join(" "));
  if (!q) return 0;
  if (terms === q) return 120;
  if (terms.includes(q)) return 105;
  const queryTokens = q.split(/\s+/).filter(Boolean);
  const targetTokens = terms.split(/\s+/).filter(Boolean);
  let total = 0;
  for (const token of queryTokens) {
    let best = 0;
    for (const target of targetTokens) {
      if (target === token) best = Math.max(best, 30);
      else if (target.startsWith(token) || token.startsWith(target)) best = Math.max(best, 23);
      else if (target.includes(token) || token.includes(target)) best = Math.max(best, 19);
      else {
        const distance = editDistance(token, target);
        const threshold = token.length <= 4 ? 1 : token.length <= 8 ? 2 : 3;
        if (distance <= threshold) best = Math.max(best, 22 - distance * 3);
      }
    }
    if (!best) return 0;
    total += best;
  }
  return total / queryTokens.length + (normalizeSearch(item.label).includes(q) ? 8 : 0);
}

export function MobileDashboard({
  userGreetingName,
  hasPermission,
  metrics,
  todayEvents,
  upcomingEvents,
  alerts,
  onNavigate,
  onQuickAction,
}: MobileDashboardProps) {
  const [search, setSearch] = useState("");
  const searchResults = useMemo(() => {
    const query = search.trim();
    if (!query) return [];
    return MOBILE_SEARCH_ITEMS
      .filter((item) => !item.permission || hasPermission(item.permission))
      .map((item) => ({ item, score: scoreSearchMatch(query, item) }))
      .filter((result) => result.score >= 13)
      .sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label))
      .slice(0, 6);
  }, [search, hasPermission]);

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



      <section className="scag-mobile-search-section" aria-label="Search and quick actions">
        <label className="scag-mobile-search-field">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSearch("");
              if (event.key === "Enter" && searchResults[0]) onNavigate(searchResults[0].item.page);
            }}
            placeholder="Search anything..."
            aria-label="Search mobile pages"
            autoComplete="off"
          />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search">×</button>}
        </label>
        {search.trim() && (
          <div className="scag-mobile-search-results" role="listbox" aria-label="Search results">
            {searchResults.length ? searchResults.map(({ item }) => (
              <button key={item.page} type="button" role="option" aria-selected="false" onClick={() => { onNavigate(item.page); setSearch(""); }}>
                <span>{item.label}</span><span aria-hidden="true">›</span>
              </button>
            )) : <p>No matching mobile pages found.</p>}
          </div>
        )}
      </section>

      <section aria-label="Quick actions">
        <div className="scag-mobile-section-eyebrow">QUICK ACTIONS</div>
        <div className="scag-mobile-quick-actions scag-mobile-quick-actions--icons">
          {hasPermission("finance.read") ? (
            <button type="button" className="scag-mobile-action" onClick={() => onQuickAction("payment")}>
              <span className="scag-mobile-action__icon" aria-hidden="true">₱</span><span>Record Payment</span>
            </button>
          ) : null}
          {hasPermission("finance.read") ? (
            <button type="button" className="scag-mobile-action" onClick={() => onQuickAction("expense")}>
              <span className="scag-mobile-action__icon" aria-hidden="true">↗</span><span>Record Expense</span>
            </button>
          ) : null}
          {hasPermission("calendar.manage") ? (
            <button type="button" className="scag-mobile-action" onClick={() => onQuickAction("calendar")}>
              <span className="scag-mobile-action__icon" aria-hidden="true">▦</span><span>Open Calendar</span>
            </button>
          ) : null}
          {(hasPermission("finance.read")) && (
            <button type="button" className="scag-mobile-action" onClick={() => onQuickAction("salary-advance")}>
              <span className="scag-mobile-action__icon" aria-hidden="true">＋</span><span>Salary Advances</span>
            </button>
          )}
        </div>
      </section>

      <section className="scag-mobile-card" aria-label="Events today">
        <div className="scag-mobile-card-heading"><strong>Events Today</strong><button type="button" onClick={() => onNavigate("calendar")}>See calendar</button></div>
        {todayEvents.length === 0 ? <div className="scag-mobile-muted">No events scheduled for today.</div> : (
          <ul className="scag-mobile-event-list">{todayEvents.slice(0, 3).map((ev) => <li key={ev.id}><strong>{ev.title}</strong><span>{ev.dateLabel}</span></li>)}</ul>
        )}
      </section>

      <section className="scag-mobile-card" aria-label="Upcoming events">
        <div className="scag-mobile-card-heading">
          <strong>Upcoming Events</strong>
          <button
            type="button"
            onClick={() => onNavigate("calendar")}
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