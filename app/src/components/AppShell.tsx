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
import { usePermissions } from "../hooks/usePermissions";
import { navigation, type Page } from "../types/navigation";

type Props = { session: Session; isOnline: boolean; onSignOut: () => void };

const pagePath = (page: Page) => `/${page}`;

function pageFromPath(pathname: string): Page | null {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  if (cleanPath === "/") return "dashboard";
  if (cleanPath === "/more") return "more";
  if (cleanPath === "/role-permissions") return "users";
  if (
    ["/inventory", "/inventory-ready", "/inventory-attention"].includes(
      cleanPath,
    )
  )
    return "inventory";
  if (
    ["/finance", "/finance/payments", "/finance/expenses"].includes(cleanPath)
  )
    return "finance";
  const match = navigation.find((item) => pagePath(item.id) === cleanPath);
  return match?.id ?? null;
}

export function AppShell({ session, isOnline, onSignOut }: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  const email = session.user.email ?? "Signed-in user";
  const page = pageFromPath(location.pathname) ?? "dashboard";

  const { hasPermission, loading: permissionsLoading } = usePermissions(
    session.user.id,
  );
  const canReadFinance = !permissionsLoading && hasPermission("finance.read");
  const isAdmin =
    !permissionsLoading &&
    hasPermission("system.manage_users") &&
    hasPermission("system.manage_configuration");

  useEffect(() => {
    if (location.pathname === "/") {
      navigate("/dashboard", { replace: true });
      return;
    }
    if (!pageFromPath(location.pathname)) {
      navigate("/dashboard", { replace: true });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (!permissionsLoading && page === "finance" && !canReadFinance) {
      navigate("/dashboard", { replace: true });
    }
  }, [permissionsLoading, page, canReadFinance, navigate]);

  function renderPage() {
    switch (page) {
      case "dashboard":
        return <Dashboard />;
      case "more":
        return (
          <MobileMoreMenu
            open
            onClose={() => {}}
            onNavigate={(nextPage) => navigate(pagePath(nextPage))}
            onSignOut={onSignOut}
            hasPermission={hasPermission}
            isAdmin={isAdmin}
            userDisplayName={email}
            onOpenNotifications={() => window.dispatchEvent(new CustomEvent("scag:open-notifications"))}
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
          email={email}
          userId={session.user.id}
          mobileOpen={mobileMenuOpen}
          onNavigate={(nextPage) => navigate(pagePath(nextPage))}
          onClose={closeMobileMenu}
          onSignOut={onSignOut}
        />
        <div className={`workspace${mobileMenuOpen ? " is-pushed" : ""}`}>
          <AppTopBar
            pageLabel={
              (location.pathname.replace(/\/+$/, "") === "/role-permissions"
                ? "Roles & Permissions"
                : page === "more" ? "More" : navigation.find((item) => item.id === page)?.label) ?? "SCAG"
            }
            onMenuClick={() => setMobileMenuOpen((open) => !open)}
            menuOpen={mobileMenuOpen}
            pushed={mobileMenuOpen}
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
            <div className="workspace-content" key={location.pathname}>
              <Suspense
                fallback={
                  <PageSkeleton variant={page === "calendar" ? "calendar" : page === "schools" || page === "inventory" ? "cards" : "table"} label={`Loading ${page.replace(/-/g, " ")}`} />
                }
              >
                {renderPage()}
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
            if (tab === "home") navigate(pagePath("dashboard"));
            else if (tab === "schools") navigate(pagePath("schools"));
            else if (tab === "finance" && canReadFinance)
              navigate(pagePath("finance"));
            else if (tab === "calendar") navigate(pagePath("calendar"));
            else if (tab === "more") navigate("/more");
          }}
        />

      </div>
    </ToastProvider>
  );
}
