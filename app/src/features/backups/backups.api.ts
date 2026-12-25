import { getSupabaseClient } from "../../lib/supabase";

export type BackupRun = {
  id: string;
  backup_type: "automatic" | "manual" | "pre_update" | "safety";
  status: "in_progress" | "completed" | "failed";
  size_bytes: number | null;
  sha256: string | null;
  row_counts: Record<string, number> | null;
  verification_status: "unverified" | "passed" | "failed";
  verification_detail: string | null;
  verified_at: string | null;
  downloaded_at: string | null;
  error_message: string | null;
  created_by: string | null;
  created_at: string;
  completed_at: string | null;
};

export type BackupOperation = {
  id: string;
  kind: "backup" | "verify" | "restore";
  backup_id: string | null;
  status: "queued" | "running" | "succeeded" | "failed";
  step: string;
  progress: number;
  message: string | null;
  requested_by: string | null;
  created_at: string;
  updated_at: string;
};

export const TYPE_LABELS: Record<BackupRun["backup_type"], string> = {
  automatic: "Automatic", manual: "Manual", pre_update: "Pre-update", safety: "Safety (before restore)",
};

export const isActive = (op?: BackupOperation) => op?.status === "queued" || op?.status === "running";

export async function loadBackups() {
  const client = getSupabaseClient();
  const [runs, operations] = await Promise.all([
    client.from("backup_runs").select("*").neq("status", "deleted").order("created_at", { ascending: false }).limit(500),
    client.from("backup_operations").select("*").order("created_at", { ascending: false }).limit(1),
  ]);
  if (runs.error) throw new Error(runs.error.message);
  if (operations.error) throw new Error(operations.error.message);
  const operation = operations.data?.[0] as BackupOperation | undefined;
  const ids = [...new Set([...(runs.data ?? []).map((r) => r.created_by), operation?.requested_by].filter(Boolean))] as string[];
  const names: Record<string, string> = {};
  if (ids.length) {
    const { data } = await client.from("profiles").select("id,display_name").in("id", ids);
    for (const p of data ?? []) names[p.id] = p.display_name;
  }
  return { runs: (runs.data ?? []) as BackupRun[], operation, names };
}

export async function backupAction<T = { success: true }>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke("backup-admin", { body: { action, ...body } });
  if (error) {
    let message = "The backup service could not be reached. Check that the backup-admin function is deployed.";
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try { message = (await context.clone().json())?.error || message; } catch { /* keep default */ }
    }
    throw new Error(message);
  }
  return data as T;
}

/** The daily schedule runs at 18:00 UTC (2:00 AM in the Philippines). */
export function nextScheduledBackup(now = new Date()) {
  const next = new Date(now);
  next.setUTCHours(18, 0, 0, 0);
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

export function formatSize(bytes: number | null) {
  if (bytes == null) return "—";
  return bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}
