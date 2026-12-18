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
  return <main className="loading-screen" role="status">Loading…</main>;
}


type AuthView = "sign-in" | "forgot-password" | "reset-password";

function hasRecoveryRedirect() {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return query.get("auth") === "reset-password" || hash.get("type") === "recovery";
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authView, setAuthView] = useState<AuthView>(() => hasRecoveryRedirect() ? "reset-password" : "sign-in");
  const isOnline = useNetworkStatus();

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) reportError("Restoring session failed", error);
        setSession(data.session);
        if (hasRecoveryRedirect()) setAuthView("reset-password");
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
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Keep mounted screens synchronized with changes made by other users/devices.
  // Realtime events invalidate only the affected feature queries; a light polling
  // fallback covers tables that have not yet been added to the Supabase publication.
  useEffect(() => {
    if (!session || !supabase) return;

    const tables = [
      "academic_years", "activity_logs", "calendar_event_types", "calendar_events",
      "distributions", "employees", "expenses", "expense_categories", "inventory_items",
      "notifications", "payments", "payroll_records", "payroll_periods", "payroll_payments",
      "salary_advances", "profiles", "rental_packages", "rentals", "returns",
      "role_permissions", "school_academic_years", "school_sections", "school_students",
      "school_years", "schools", "user_permission_overrides", "user_roles", "stock",
      "stock_movements", "stock_transfers", "stock_adjustments", "stock_requests",
      "stock_request_items",
    ];

    // Any committed change can affect multiple derived screens (for example a
    // payment affects Finance, Dashboard and Reports). Invalidate all active
    // queries instead of relying on feature-specific key prefixes that can
    // silently miss a screen. Inactive cached queries refresh when next opened.
    const invalidateChangedData = (changed: Set<string>) => {
      console.info("[SCAG] Database change received; refreshing active data:", [...changed]);
      void queryClient.invalidateQueries({ refetchType: "active" });
    };

    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const changedTables = new Set<string>();
    const scheduleRefresh = (table: string) => {
      changedTables.add(table);
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        const changed = new Set(changedTables);
        changedTables.clear();
        invalidateChangedData(changed);
      }, 180);
    };

    const channel = supabase.channel(`scag-realtime-${session.user.id}`);
    for (const table of tables) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => scheduleRefresh(table));
    }

    channel.subscribe((status, error) => {
      if (status === "SUBSCRIBED") {
        console.info("[SCAG] Realtime connected");
        // Refresh active views after first connection or a successful reconnect.
        void queryClient.invalidateQueries({ refetchType: "active" });
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        console.warn("[SCAG] Realtime connection status:", status, error ?? "");
      }
    });

    // Safety net for missed events / tables not yet published. This refreshes
    // active queries only (never reloads the document) every 10 seconds while
    // online. Realtime remains the primary, near-immediate update mechanism.
    const fallbackRefresh = window.setInterval(() => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      void queryClient.invalidateQueries({ refetchType: "active" });
    }, 10_000);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({ refetchType: "active" });
      }
    };
    const onOnline = () => { void queryClient.invalidateQueries({ refetchType: "active" }); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      window.clearInterval(fallbackRefresh);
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
  if (loading) return <main className="loading-screen">Loading Serrano’s Cap and Gown…</main>;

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
          supabase?.auth.signOut().catch((error: unknown) => reportError("Sign-out failed", error));
        }} />
      </Suspense>
    </ErrorBoundary>
  );
}
