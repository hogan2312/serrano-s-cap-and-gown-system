import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";

const Dashboard = lazy(() =>
  import("../features/dashboard/Dashboard").then((module) => ({
    default: module.Dashboard,
  })),
);
const PlaceholderPage = lazy(() =>
  import("../features/shared/PlaceholderPage").then((module) => ({
    default: module.PlaceholderPage,
  })),
);
const SchoolManagementPage = lazy(
  () => import("../features/schools/SchoolManagementPage"),
);
const StudentsPage = lazy(() => import("../features/students/StudentsPage"));
const UsersPage = lazy(() => import("../features/users/UsersPage"));
const RolesPage = lazy(() => import("../features/roles/RolesPage"));
const ActivityLogsPage = lazy(
  () => import("../features/activity/ActivityLogs"),
);
const SystemSettingsPage = lazy(
  () => import("../features/settings/SystemSettingsPage"),
);
const BackupManagementPage = lazy(
  () => import("../features/backups/BackupManagementPage"),
);
const InventoryPage = lazy(() => import("../features/inventory/InventoryPage"));
const PayrollPage = lazy(() =>
  import("../features/shared/PayrollPage").then((m) => ({
    default: m.PayrollPage,
  })),
);
const FinancePage = lazy(() =>
  import("../features/shared/FinancePage").then((m) => ({
    default: m.FinancePage,
  })),
);
const CalendarPage = lazy(() =>
  import("../features/shared/CalendarPage").then((m) => ({
    default: m.CalendarPage,
  })),
);
const ReportsPage = lazy(() =>
  import("../features/shared/ReportsPage").then((m) => ({
    default: m.ReportsPage,
  })),
);

import { Sidebar } from "./layout/Sidebar";
import { AppTopBar } from "./layout/AppTopBar";
import { MobileBottomNav, pageToMobileTab } from "./layout/MobileBottomNav";
import { MobileMoreMenu } from "./layout/MobileMoreMenu";
import { ToastProvider } from "./ui/ToastProvider";
import { PageSkeleton } from "./ui/AsyncState";
import { PageNotFound } from "./PageNotFound";
import { usePermissions } from "../hooks/usePermissions";
import { useAppSettings } from "../hooks/useAppSettings";
import { navigation, type Page } from "../types/navigation";
import type { PermissionCode } from "../types/permissions";

type Props = { session: Session; isOnline: boolean; onSignOut: () => void };

const pagePath = (page: Page) => `/${page}`;

function pageFromPath(pathname: string): Page | null {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const exactRoutes: Record<string, Page> = {
    "/": "dashboard",
    "/dashboard": "dashboard",
    "/more": "more",
    "/role-permissions": "users",
    "/users": "users",
    "/user-management": "users",
    "/activity": "activity",
    "/activity-logs": "activity",
    "/settings": "settings",
    "/system-settings": "settings",
    "/backups": "backups",
    "/backup-management": "backups",
    "/inventory": "inventory",
    "/finance": "finance",
    "/finance/payments": "finance",
    "/finance/expenses": "finance",
    "/schools": "schools",
    "/students": "students",
    "/calendar": "calendar",
    "/reports": "reports",
    "/employees": "employees",
    "/salary-setup": "salary-setup",
    "/payroll": "payroll",
    "/salary-advances": "salary-advances",
  };
  if (exactRoutes[cleanPath]) return exactRoutes[cleanPath];

  // School records can be opened from nested school/section/student links.
  // Accept only known resource-shaped paths, not arbitrary misspellings.
  if (/^\/schools\/[^/]+(?:\/(?:sections|students|years|academic-years)(?:\/[^/]+)*)?$/.test(cleanPath)) {
    return "schools";
  }
  if (/^\/students\/(?:[^/]+|import|labels|ocr)$/.test(cleanPath)) return "students";
  if (/^\/inventory\/(?:stock|movements|transfers|adjustments|requests)$/.test(cleanPath)) return "inventory";
  if (/^\/finance\/(?:payments|expenses)\/[^/]+$/.test(cleanPath)) return "finance";
  if (/^\/calendar\/(?:events|event-types)(?:\/[^/]+)?$/.test(cleanPath)) return "calendar";
  if (/^\/reports\/(?:students|finance|inventory|payroll)$/.test(cleanPath)) return "reports";
  if (/^\/(?:employees|salary-setup|payroll|salary-advances)\/[^/]+$/.test(cleanPath)) {
    return cleanPath.startsWith("/employees/") ? "employees"
      : cleanPath.startsWith("/salary-setup/") ? "salary-setup"
        : cleanPath.startsWith("/salary-advances/") ? "salary-advances" : "payroll";
  }
  return null;
}

export function AppShell({ session, isOnline, onSignOut }: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  // All navigation controls must update React Router through this single path.
  const navigateToPage = useCallback((nextPage: Page) => {
    setMobileMenuOpen(false);
    navigate(pagePath(nextPage));
  }, [navigate]);

  // A route change should always reveal the newly selected page at its top.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      document.querySelector(".workspace-main")?.scrollTo({ top: 0, left: 0, behavior: "auto" });
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
    return () => cancelAnimationFrame(frame);
  }, [location.pathname]);

  const email = session.user.email ?? "Signed-in user";
  const resolvedPage = pageFromPath(location.pathname);
  const page = resolvedPage ?? "dashboard";

  const { hasPermission, loading: permissionsLoading } = usePermissions(
    session.user.id,
  );
  // Pages format money and dates from these, so load them before rendering.
  const settingsLoading = useAppSettings().isLoading;
  const canReadFinance = !permissionsLoading && hasPermission("finance.read");
  const isAdmin =
    !permissionsLoading &&
    hasPermission("system.manage_users") &&
    hasPermission("system.manage_configuration");

  useEffect(() => {
    if (location.pathname === "/") {
      navigate("/dashboard", { replace: true });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (permissionsLoading || !resolvedPage) return;
    const requiredPermission: Partial<Record<Page, PermissionCode>> = {
      schools: "operations.read",
      students: "operations.read",
      inventory: "operations.read",
      calendar: "calendar.manage",
      reports: "reports.read",
      finance: "finance.read",
      employees: "finance.read",
      "salary-setup": "finance.read",
      payroll: "finance.read",
      "salary-advances": "finance.read",
      users: "system.manage_users",
      activity: "audit.read",
      settings: "system.manage_configuration",
      backups: "recovery.manage",
    };
    const required = requiredPermission[resolvedPage];
    if (required && !hasPermission(required)) {
      navigate("/dashboard", { replace: true, state: { accessDenied: true } });
    }
  }, [permissionsLoading, resolvedPage, hasPermission, navigate]);

  function renderPage() {
    if (!resolvedPage) return <PageNotFound />;
    switch (page) {
      case "dashboard":
        return <Dashboard />;
      case "more":
        return (
          <MobileMoreMenu
            open
            onClose={() => {}}
            onNavigate={navigateToPage}
            hasPermission={hasPermission}
            isAdmin={isAdmin}
            userDisplayName={email}
          />
        );
      case "schools":
        return <SchoolManagementPage />;
      case "students":
        return <StudentsPage />;
      case "users":
        return location.pathname.replace(/\/+$/, "") === "/role-permissions" ? (
          <RolesPage />
        ) : (
          <UsersPage />
        );
      case "activity":
        return <ActivityLogsPage />;
      case "settings":
        return <SystemSettingsPage />;
      case "backups":
        return <BackupManagementPage />;
      case "inventory":
        return <InventoryPage />;
      case "finance":
        return (
          <FinancePage
            initialSection={
              location.pathname.endsWith("/payments")
                ? "payments"
                : location.pathname.endsWith("/expenses")
                  ? "expenses"
                  : "receivables"
            }
          />
        );
      case "employees":
        return <PayrollPage initialTab="employees" />;
      case "salary-setup":
        return <PayrollPage initialTab="salary-setup" />;
      case "payroll":
        return <PayrollPage initialTab="payroll" />;
      case "salary-advances":
        return <PayrollPage initialTab="advances" />;
      case "calendar":
        return <CalendarPage />;
      case "reports":
        return <ReportsPage />;
      default:
        return <PlaceholderPage page={page} />;
    }
  }

  return (
    <ToastProvider>
      <div className="app-shell">
        {mobileMenuOpen && (
          <button
            type="button"
            className="sidebar-scrim is-visible"
            aria-label="Close navigation menu"
            onClick={closeMobileMenu}
          />
        )}
        <Sidebar
          page={page}
          isOnline={isOnline}
          mobileOpen={mobileMenuOpen}
          onNavigate={navigateToPage}
          onClose={closeMobileMenu}
        />
        <div className={`workspace${mobileMenuOpen ? " is-pushed" : ""}`}>
          <AppTopBar
            pageLabel={
              !resolvedPage
                ? "Page Not Found"
                : (location.pathname.replace(/\/+$/, "") === "/role-permissions"
                    ? "Roles & Permissions"
                    : page === "more" ? "More" : navigation.find((item) => item.id === page)?.label ?? "SCAG")
            }
            onMenuClick={() => setMobileMenuOpen((open) => !open)}
            menuOpen={mobileMenuOpen}
            pushed={mobileMenuOpen}
            userId={session.user.id}
            email={email}
            onSignOut={onSignOut}
          />
          <main
            className="workspace-main scag-has-mobile-nav"
            inert={mobileMenuOpen}
            style={{
              paddingBottom: "calc(72px + env(safe-area-inset-bottom, 0px))",
            }}
          >
            {!isOnline && (
              <div className="network-banner" role="status">
                You’re offline. Cached app files may be available, but changes
                are read-only until your connection returns.
              </div>
            )}
            {/* Keep the active feature mounted across nested resource URLs. School and
                section workspaces own local state that must survive /schools/:id
                and /schools/:id/sections/:sectionId navigation. Page components
                still unmount naturally when the resolved feature changes. */}
            <div className="workspace-content" key={page}>
              <Suspense
                fallback={
                  <PageSkeleton variant={page === "calendar" ? "calendar" : page === "schools" || page === "inventory" ? "cards" : "table"} label={`Loading ${page.replace(/-/g, " ")}`} />
                }
              >
                {settingsLoading ? <PageSkeleton label="Loading settings" /> : renderPage()}
              </Suspense>
            </div>
          </main>

        </div>
        {/* Keep mobile navigation outside the workspace so transforms and
            scrolling containers cannot trap its fixed positioning. */}
        <MobileBottomNav
          activeTab={pageToMobileTab(page)}
          canReadFinance={canReadFinance}
          onSelectTab={(tab) => {
            if (tab === "home") navigateToPage("dashboard");
            else if (tab === "schools") navigateToPage("schools");
            else if (tab === "finance" && canReadFinance)
              navigateToPage("finance");
            else if (tab === "calendar") navigateToPage("calendar");
            else if (tab === "more") navigateToPage("more");
          }}
        />

      </div>
    </ToastProvider>
  );
}
