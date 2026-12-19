import { lazy, Suspense, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { ErrorBoundary } from "../components/ErrorBoundary";
import { useNetworkStatus } from "../hooks/useNetworkStatus";
import { reportError } from "../lib/errors";
import { hasSupabaseConfiguration, supabase } from "../lib/supabase";
import { queryClient } from "../lib/query/queryClient";

const AppShell = lazy(() =>
  import("../components/AppShell").then((module) => ({ default: module.AppShell })),
);
const SignInScreen = lazy(() =>
  import("../features/auth/SignInScreen").then((module) => ({
    default: module.SignInScreen,
  })),
);
const ForgotPasswordPage = lazy(() => import("../features/auth/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("../features/auth/ResetPasswordPage"));
const SetupScreen = lazy(() =>
  import("../features/setup/SetupScreen").then((module) => ({
    default: module.SetupScreen,
  })),
);

function AuthLoading() {
  return (
    <main className="scag-auth-loading" role="status" aria-label="Loading SCAG">
      <div className="scag-auth-loading__brand" aria-hidden="true" />
      <div className="scag-auth-loading__line scag-auth-loading__line--title" />
      <div className="scag-auth-loading__line" />
      <div className="scag-auth-loading__line scag-auth-loading__line--short" />
      <div className="scag-auth-loading__card" />
    </main>
  );
}


type AuthView = "sign-in" | "forgot-password" | "reset-password";

const AUTH_PATHS: Record<AuthView, string> = {
  "sign-in": "/login",
  "forgot-password": "/forgot-password",
  "reset-password": "/reset-password",
};

function authViewFromLocation(): AuthView {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  if (query.get("auth") === "reset-password" || hash.get("type") === "recovery") {
    return "reset-password";
  }
  const cleanPath = window.location.pathname.replace(/\/+$/, "") || "/";
  if (cleanPath === "/forgot-password") return "forgot-password";
  if (cleanPath === "/reset-password") return "reset-password";
  return "sign-in";
}

function syncAuthUrl(view: AuthView) {
  const target = AUTH_PATHS[view];
  const current = window.location.pathname.replace(/\/+$/, "") || "/";
  if (current !== target) {
    window.history.replaceState({}, document.title, target + window.location.search + window.location.hash);
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authView, setAuthView] = useState<AuthView>(() => authViewFromLocation());
  const isOnline = useNetworkStatus();

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) reportError("Restoring session failed", error);
        setSession(data.session);
        if (authViewFromLocation() === "reset-password") setAuthView("reset-password");
        setLoading(false);
      })
      .catch((error: unknown) => {
        reportError("Restoring session failed", error);
        setLoading(false);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === "PASSWORD_RECOVERY") setAuthView("reset-password");
      if (event === "SIGNED_OUT") {
        queryClient.clear();
        setAuthView("sign-in");
        syncAuthUrl("sign-in");
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Keep all mounted screens synchronized with Supabase changes from other users/devices.
  useEffect(() => {
    if (!loading && !session) {
      syncAuthUrl(authView);
    }
  }, [loading, session, authView]);

  useEffect(() => {
    if (!session || !supabase) return;
    const tables = [
      "academic_years", "activity_logs", "calendar_event_types", "calendar_events",
      "distributions", "employees", "expenses", "inventory_items", "notifications",
      "payments", "payroll_records", "payroll_periods", "payroll_payments", "salary_advances",
      "profiles", "rental_packages", "rentals", "returns", "role_permissions",
      "school_academic_years", "school_sections", "school_students", "school_years",
      "schools", "user_permission_overrides", "user_roles", "stock", "stock_movements",
      "stock_transfers", "stock_adjustments", "stock_requests", "stock_request_items",
    ];
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const changedTables = new Set<string>();
    const tableGroups: Record<string, string[]> = {
      academic_years: ["academic_years", "school_years", "school_academic_years"],
      calendar: ["calendar_events", "calendar_event_types", "school_academic_years", "academic_years", "schools"],
      students: ["school_students", "school_sections", "school_years", "schools", "academic_years"],
      inventory: ["inventory_items", "stock", "stock_movements", "stock_transfers", "stock_adjustments", "stock_requests", "stock_request_items"],
      finance: ["payments", "expenses", "rentals", "rental_packages", "distributions", "returns"],
      payroll: ["employees", "payroll_records", "payroll_periods", "payroll_payments", "salary_advances"],
      users: ["profiles", "user_roles", "role_permissions", "user_permission_overrides"],
      activity: ["activity_logs"],
    };
    const dashboardTables = new Set(tables);
    const channel = supabase.channel(`scag-realtime-${session.user.id}`);
    const scheduleRefresh = (table: string) => {
      changedTables.add(table);
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        const changed = new Set(changedTables);
        changedTables.clear();
        // Refresh only cached table queries whose source table changed.
        void queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] === "table-rows" && changed.has(String(query.queryKey[1])),
        });
        // Refresh feature aggregates affected by the changed source tables.
        if ([...changed].some((tableName) => dashboardTables.has(tableName))) {
          void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        }
        for (const [group, groupTables] of Object.entries(tableGroups)) {
          if (!groupTables.some((tableName) => changed.has(tableName))) continue;
          const prefixes: Record<string, readonly unknown[][]> = {
            academic_years: [["academic-management"], ["students"]],
            calendar: [["calendar"], ["table-rows", "calendar_events"], ["dashboard"]],
            students: [["students"], ["academic-management"], ["dashboard"]],
            inventory: [["inventory"], ["table-rows", "inventory_items"], ["dashboard"]],
            finance: [["finance"], ["table-rows", "payments"], ["table-rows", "expenses"], ["dashboard"]],
            payroll: [["payroll"], ["table-rows", "employees"], ["dashboard"]],
            users: [["users"], ["role-permissions"]],
            activity: [["activity-logs"]],
          };
          for (const queryKey of prefixes[group] ?? []) {
            void queryClient.invalidateQueries({ queryKey });
          }
        }
      }, 180);
    };
    for (const table of tables) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => scheduleRefresh(table));
    }
    channel.subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.warn("[SCAG] Realtime connection status:", status);
      }
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({ predicate: (query) => query.state.status === "success" && Date.now() - query.state.dataUpdatedAt > 60_000 });
      }
    };
    const onOnline = () => { void queryClient.invalidateQueries(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      void supabase?.removeChannel(channel);
    };
  }, [session?.user.id]);

  async function finishPasswordReset() {
    await supabase?.auth.signOut();
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState({}, document.title, cleanUrl);
    queryClient.clear();
    setSession(null);
    setAuthView("sign-in");
  }

  if (!hasSupabaseConfiguration) return <Suspense fallback={<AuthLoading />}><SetupScreen /></Suspense>;
  if (loading) return <AuthLoading />;

  if (authView === "reset-password") {
    return <Suspense fallback={<AuthLoading />}><ResetPasswordPage onComplete={finishPasswordReset} /></Suspense>;
  }

  if (!session) {
    if (authView === "forgot-password") {
      return <Suspense fallback={<AuthLoading />}><ForgotPasswordPage onBackToSignIn={() => setAuthView("sign-in")} /></Suspense>;
    }
    return <Suspense fallback={<AuthLoading />}><SignInScreen onSignIn={(nextSession) => { setSession(nextSession); setAuthView("sign-in"); }} onForgotPassword={() => setAuthView("forgot-password")} /></Suspense>;
  }

  return (
    <ErrorBoundary>
      <Suspense fallback={<AuthLoading />}>
        <AppShell session={session} isOnline={isOnline} onSignOut={() => {
          setSession(null);
          queryClient.clear();
          setAuthView("sign-in");
          syncAuthUrl("sign-in");
          supabase?.auth.signOut().catch((error: unknown) => reportError("Sign-out failed", error));
        }} />
      </Suspense>
    </ErrorBoundary>
  );
}
