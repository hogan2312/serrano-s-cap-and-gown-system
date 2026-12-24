import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

// Authorised front door for backups. The dump/restore work itself runs in GitHub
// Actions (PostgreSQL tools cannot run inside an Edge Function).
const BUCKET = "scag-backups";
const WORKFLOW = "scag-backup.yml";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: Record<string, unknown>, status = 200) => Response.json(body, { status });

class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function github() {
  const repo = Deno.env.get("GITHUB_REPO");
  const token = Deno.env.get("GITHUB_DISPATCH_TOKEN");
  if (!repo || !token) throw new HttpError("The backup runner is not configured. Set the GITHUB_REPO and GITHUB_DISPATCH_TOKEN function secrets.", 500);
  return {
    url: `https://api.github.com/repos/${repo}/actions/workflows/${WORKFLOW}`,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "scag-backup-admin",
    },
    ref: Deno.env.get("GITHUB_REF") || "main",
  };
}

async function audit(admin: any, actor: string, action: string, entityId: string | null, details: Record<string, unknown> = {}) {
  const { error } = await admin.from("activity_logs").insert({
    actor_id: actor, action, entity_type: "backups", entity_id: entityId, after_data: details,
  });
  if (error) throw new Error(`Unable to record the activity log: ${error.message}`);
}

/** Marks requests that never finished as failed so they do not block new ones. */
async function expireStale(admin: any) {
  const cutoff = new Date(Date.now() - 75 * 60_000).toISOString();
  const { data } = await admin.from("backup_operations")
    .update({ status: "failed", step: "Failed", message: "The backup runner did not finish in time.", updated_at: new Date().toISOString() })
    .in("status", ["queued", "running"]).lt("updated_at", cutoff).select("backup_id, kind");
  for (const op of data ?? []) {
    if (op.kind === "backup" && op.backup_id) {
      await admin.from("backup_runs").update({ status: "failed", error_message: "The backup runner did not finish in time." })
        .eq("id", op.backup_id).eq("status", "in_progress");
    }
  }
  await admin.from("backup_runs").update({ status: "failed", error_message: "The backup did not finish in time." })
    .eq("status", "in_progress").lt("created_at", cutoff);
}

async function startOperation(admin: any, actor: string, kind: "backup" | "verify" | "restore", backupId: string) {
  const gh = github();
  const { data: op, error } = await admin.from("backup_operations")
    .insert({ kind, backup_id: backupId, requested_by: actor }).select("id").single();
  if (error) {
    if (error.code === "23505") throw new HttpError("Another backup, verification or restore is already running. Wait for it to finish.", 409);
    throw error;
  }
  const response = await fetch(`${gh.url}/dispatches`, {
    method: "POST",
    headers: gh.headers,
    body: JSON.stringify({ ref: gh.ref, inputs: { operation_id: op.id } }),
  });
  if (!response.ok) {
    console.error("GitHub dispatch failed", response.status, await response.text());
    const message = `The backup runner could not be started (GitHub returned ${response.status}).`;
    await admin.from("backup_operations").update({ status: "failed", step: "Failed", message }).eq("id", op.id);
    throw new HttpError(message, 502);
  }
  return op.id as string;
}

async function completedBackup(admin: any, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) throw new HttpError("A valid backup is required.");
  const { data, error } = await admin.from("backup_runs").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data || data.status !== "completed") throw new HttpError("That backup is not available.", 404);
  return data;
}

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    try {
      if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
      const actor = ctx.userClaims?.id;
      if (!actor) return json({ error: "Authentication required." }, 401);
      const admin: any = ctx.supabaseAdmin;

      // Checked with the caller's own session, so roles and overrides apply.
      const { data: allowed, error: permissionError } = await (ctx.supabase as any)
        .rpc("current_user_has_permission", { requested_permission: "recovery.manage" });
      if (permissionError) throw permissionError;
      const { data: profile } = await admin.from("profiles").select("is_active").eq("id", actor).maybeSingle();
      if (allowed !== true || !profile?.is_active) return json({ error: "You do not have permission to manage backups." }, 403);

      const body = await req.json();
      await expireStale(admin);

      switch (body.action) {
        case "status": {
          let runner = "Not configured";
          try {
            const gh = github();
            const response = await fetch(gh.url, { headers: gh.headers });
            runner = response.ok && (await response.json()).state === "active" ? "Ready" : "Unreachable";
          } catch (error) {
            if (!(error instanceof HttpError)) runner = "Unreachable";
          }
          const { data: bucket } = await admin.storage.getBucket(BUCKET);
          return json({ runner, storage: bucket && !bucket.public ? "Ready" : "Unavailable" });
        }

        case "create": {
          const type = body.backup_type === "pre_update" ? "pre_update" : "manual";
          const { data: run, error } = await admin.from("backup_runs")
            .insert({ backup_type: type, created_by: actor }).select("id").single();
          if (error) throw error;
          try {
            await startOperation(admin, actor, "backup", run.id);
          } catch (error) {
            await admin.from("backup_runs").update({ status: "failed", error_message: (error as Error).message }).eq("id", run.id);
            throw error;
          }
          await audit(admin, actor, "BACKUP_REQUESTED", run.id, { type });
          return json({ success: true });
        }

        case "verify": {
          const run = await completedBackup(admin, body.backup_id);
          await startOperation(admin, actor, "verify", run.id);
          await audit(admin, actor, "BACKUP_VERIFY_REQUESTED", run.id);
          return json({ success: true });
        }

        case "restore": {
          if (body.confirmation !== "RESTORE") throw new HttpError("Type RESTORE to confirm.");
          const run = await completedBackup(admin, body.backup_id);
          await audit(admin, actor, "RESTORE_REQUESTED", run.id, { backup_created_at: run.created_at, type: run.backup_type });
          await startOperation(admin, actor, "restore", run.id);
          return json({ success: true });
        }

        case "download": {
          const run = await completedBackup(admin, body.backup_id);
          const filename = String(run.storage_path).split("/").pop()!;
          const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(run.storage_path, 60, { download: filename });
          if (error) throw error;
          await audit(admin, actor, "BACKUP_DOWNLOADED", run.id, { file: filename });
          await admin.from("backup_runs").update({ downloaded_at: new Date().toISOString() }).eq("id", run.id);
          return json({ url: data.signedUrl, filename });
        }

        case "delete": {
          const run = await completedBackup(admin, body.backup_id);
          const { data: newest, error: newestError } = await admin.from("backup_runs")
            .select("id").eq("status", "completed").order("created_at", { ascending: false }).limit(3);
          if (newestError) throw newestError;
          if (newest.some((row: { id: string }) => row.id === run.id)) throw new HttpError("The three most recent backups are protected.");
          if (Date.now() - new Date(run.created_at).getTime() < 7 * 86_400_000) throw new HttpError("Backups younger than 7 days are protected.");
          const { count } = await admin.from("backup_operations").select("id", { count: "exact", head: true })
            .eq("backup_id", run.id).in("status", ["queued", "running"]);
          if (count) throw new HttpError("This backup is in use.", 409);
          const { error: removeError } = await admin.storage.from(BUCKET).remove([run.storage_path]);
          if (removeError) throw removeError;
          await admin.from("backup_runs").update({ status: "deleted", deleted_at: new Date().toISOString() }).eq("id", run.id);
          await audit(admin, actor, "BACKUP_DELETED", run.id, { type: run.backup_type, created_at: run.created_at });
          return json({ success: true });
        }

        default:
          return json({ error: "Unknown action." }, 400);
      }
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error("backup-admin failed", error);
      return json({ error: "The backup request failed. Check the function logs." }, 500);
    }
  }),
};
