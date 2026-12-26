import { lazy, Suspense, useCallback, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";


import { Sidebar } from "./layout/Sidebar";
import { AppTopBar } from "./layout/AppTopBar";
import { MobileBottomNav, pageToMobileTab } from "./layout/MobileBottomNav";
import { MobileMoreMenu } from "./layout/MobileMoreMenu";
import { PageSkeleton } from "./ui/PageSkeleton";
import { skeletonForPage } from "./skeletonForPage";
import { PageNotFound } from "./PageNotFound";
import { usePermissions } from "../hooks/usePermissions";
import { useAppSettings } from "../hooks/useAppSettings";
import { navigation, type Page } from "../types/navigation";
import type { PermissionCode } from "../types/permissions";

// Each page is its own chunk. Keeping the importers lets us fetch them before they are tapped.
const pages = {
  Dashboard: () => import("../features/dashboard/Dashboard").then((m) => ({ default: m.Dashboard })),
  PlaceholderPage: () => import("../features/shared/PlaceholderPage").then((m) => ({ default: m.PlaceholderPage })),
  SchoolManagementPage: () => import("../features/schools/SchoolManagementPage"),
  StudentsPage: () => import("../features/students/StudentsPage"),
  UsersPage: () => import("../features/users/UsersPage"),
  RolesPage: () => import("../features/roles/RolesPage"),
  ActivityLogsPage: () => import("../features/activity/ActivityLogs"),
  SystemSettingsPage: () => import("../features/settings/SystemSettingsPage"),
  BackupManagementPage: () => import("../features/backups/BackupManagementPage"),
  InventoryPage: () => import("../features/inventory/InventoryPage"),
  PayrollPage: () => import("../features/shared/PayrollPage").then((m) => ({ default: m.PayrollPage })),
  FinancePage: () => import("../features/shared/FinancePage").then((m) => ({ default: m.FinancePage })),
  CalendarPage: () => import("../features/shared/CalendarPage").then((m) => ({ default: m.CalendarPage })),
  ReportsPage: () => import("../features/shared/ReportsPage").then((m) => ({ default: m.ReportsPage })),
};

const Dashboard = lazy(pages.Dashboard);
const PlaceholderPage = lazy(pages.PlaceholderPage);
const SchoolManagementPage = lazy(pages.SchoolManagementPage);
const StudentsPage = lazy(pages.StudentsPage);
const UsersPage = lazy(pages.UsersPage);
const RolesPage = lazy(pages.RolesPage);
const ActivityLogsPage = lazy(pages.ActivityLogsPage);
const SystemSettingsPage = lazy(pages.SystemSettingsPage);
const BackupManagementPage = lazy(pages.BackupManagementPage);
const InventoryPage = lazy(pages.InventoryPage);
const PayrollPage = lazy(pages.PayrollPage);
const FinancePage = lazy(pages.FinancePage);
const CalendarPage = lazy(pages.CalendarPage);
const ReportsPage = lazy(pages.ReportsPage);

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
  // All navigation controls must update React Router through this single path.
  const navigateToPage = useCallback((nextPage: Page) => {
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

  // Once the first screen is up, fetch the rest so later taps open without a wait.
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const timer = window.setTimeout(() => {
      Object.values(pages).forEach((load) => void load().catch(() => undefined));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);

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
      <div className="app-shell">
        <Sidebar page={page} isOnline={isOnline} onNavigate={navigateToPage} />
        <div className="workspace">
          <AppTopBar
            pageLabel={
              !resolvedPage
                ? "Page Not Found"
                : (location.pathname.replace(/\/+$/, "") === "/role-permissions"
                    ? "Roles & Permissions"
                    : page === "more" ? "More" : navigation.find((item) => item.id === page)?.label ?? "SCAG")
            }
            userId={session.user.id}
            email={email}
            onSignOut={onSignOut}
          />
          <main className="workspace-main">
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
                fallback={<PageSkeleton variant={skeletonForPage(page)} label={`Loading ${page.replace(/-/g, " ")}`} />}
              >
                {settingsLoading ? <PageSkeleton variant={skeletonForPage(page)} label="Loading settings" /> : renderPage()}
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
  );
}
