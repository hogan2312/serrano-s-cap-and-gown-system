import { useQuery } from "@tanstack/react-query";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatDateTime } from "../../lib/appConfig";
import { APP_VERSION } from "../../lib/appVersion";
import { getSupabaseClient } from "../../lib/supabase";
import { rpc } from "./settings.api";

type Health = { postgres_version: string; database_bytes: number; server_time: string; last_successful_backup: string | null; failed_backups_7d: number };

function realtimeCheck() {
  const client = getSupabaseClient();
  return new Promise<boolean>((resolve) => {
    const channel = client.channel(`scag-health-${Date.now()}`);
    const finish = (ok: boolean) => { window.clearTimeout(timer); resolve(ok); void client.removeChannel(channel); };
    const timer = window.setTimeout(() => finish(false), 8000);
    let done = false;
    channel.subscribe((status) => {
      if (done || (status !== "SUBSCRIBED" && status !== "CHANNEL_ERROR" && status !== "TIMED_OUT")) return;
      done = true;
      finish(status === "SUBSCRIBED");
    });
  });
}

async function runChecks() {
  const client = getSupabaseClient();
  const started = performance.now();
  const health = await rpc<Health>("get_system_health").catch(() => null);
  const latency = Math.round(performance.now() - started);
  const [auth, runner, realtime] = await Promise.all([
    client.auth.getUser().then(({ error }) => !error, () => false),
    client.functions.invoke("backup-admin", { body: { action: "status" } })
      .then(({ data, error }) => (error ? null : (data as { runner: string; storage: string })), () => null),
    realtimeCheck(),
  ]);
  return { health, latency, auth, runner, realtime, checkedAt: new Date().toISOString() };
}

const Status = ({ ok, good, bad }: { ok: boolean; good: string; bad: string }) =>
  <StatusBadge status={ok ? "success" : "danger"}>{ok ? good : bad}</StatusBadge>;

export function SystemInfoTab() {
  const checks = useQuery({ queryKey: ["system-health"], queryFn: runChecks, staleTime: 0, placeholderData: undefined });
  const data = checks.data;
  const rows: [string, React.ReactNode][] = data ? [
    ["Application version", APP_VERSION],
    ["Database connection", <Status ok={Boolean(data.health)} good={`Connected · ${data.latency} ms`} bad="Unavailable" />],
    ["Supabase Auth", <Status ok={data.auth} good="Operational" bad="Unavailable" />],
    ["Supabase Realtime", <Status ok={data.realtime} good="Operational" bad="Unavailable" />],
    ["Backup storage", data.runner ? <Status ok={data.runner.storage === "Ready"} good="Ready" bad="Unavailable" /> : "Needs backup permission"],
    ["Backup runner (GitHub)", data.runner ? <Status ok={data.runner.runner === "Ready"} good="Ready" bad={data.runner.runner} /> : "Needs backup permission"],
    ["Last successful backup", data.health?.last_successful_backup ? formatDateTime(data.health.last_successful_backup) : "None yet"],
    ["Failed backups (7 days)", data.health ? String(data.health.failed_backups_7d) : "—"],
    ["PostgreSQL version", data.health?.postgres_version ?? "—"],
    ["Database size", data.health ? `${(data.health.database_bytes / 1048576).toFixed(1)} MB` : "—"],
    ["Checked", formatDateTime(data.checkedAt)],
  ] : [];

  return (
    <Card className="admin-card">
      <div className="admin-card__head">
        <h2>System information</h2>
        <Button variant="outline" loading={checks.isFetching} loadingText="Checking…" onClick={() => void checks.refetch()}>Run checks</Button>
      </div>
      {!data ? <p className="muted" role="status">{checks.isError ? "The checks could not run. Try again." : "Running checks…"}</p> : (
        <dl className="admin-facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      )}
    </Card>
  );
}
