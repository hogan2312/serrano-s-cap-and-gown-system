import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabaseClient } from "../../lib/supabase";
import { TablePagination } from "../../components/ui/TablePagination";
import { ErrorState } from "../../components/ui/AsyncState";
import { Skeleton } from "../../components/ui/Skeleton";
import { Select } from "../../components/ui/Select";
import type { ActivityLog } from "../../types/permissions";
import { queryKeys } from "../../lib/query/queryKeys";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";

type ActorProfile = { id: string; display_name: string | null; username: string | null };

function readable(value: string) {
  return value.replaceAll("_", " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function shortReference(value: string | null) {
  if (!value) return "—";
  return `#${value.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

const HIDDEN_AUDIT_KEYS = /password|token|secret|credential|hash|salt|otp|private.?key/i;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function displayValue(value: unknown, actorNames: Record<string, string> = {}): string {
  if (value === null || value === undefined || value === "") return "Empty";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    if (UUID_PATTERN.test(value)) return actorNames[value] || `Linked record #${value.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
    // Render audit timestamps in a compact, human-readable local format.
    if (/^(?:\\d{4}-\\d{2}-\\d{2})T/.test(value)) {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) return date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
    }
    return value;
  }
  if (typeof value === "object") {
    try { return JSON.stringify(value); } catch { return "Updated value"; }
  }
  return String(value);
}

function fieldLabel(key: string) {
  return readable(key);
}

function getChanges(log: ActivityLog, actorNames: Record<string, string> = {}) {
  const before = log.before_data ?? {};
  const after = log.after_data ?? {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !HIDDEN_AUDIT_KEYS.test(key))
    .sort();

  if (log.action === "insert") {
    return keys.filter((key) => key in after).map((key) => ({ key, label: fieldLabel(key), from: "Not set", to: displayValue(after[key], actorNames), kind: "added" as const }));
  }
  if (log.action === "delete") {
    return keys.filter((key) => key in before).map((key) => ({ key, label: fieldLabel(key), from: displayValue(before[key], actorNames), to: "Removed", kind: "removed" as const }));
  }
  return keys.filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({ key, label: fieldLabel(key), from: displayValue(before[key]), to: displayValue(after[key], actorNames), kind: "changed" as const }));
}

function activitySummary(log: ActivityLog, actorNames: Record<string, string> = {}) {
  const changes = getChanges(log, actorNames);
  if (changes.length) return changes.slice(0, 2).map((change) => `${change.label}: ${change.from} → ${change.to}`).join(" · ");
  if (log.action === "insert") return "New record created";
  if (log.action === "delete") return "Record deleted";
  if (log.action === "archive") return "Record archived";
  if (log.action === "restore") return "Record restored";
  return "Action recorded; no field-level details were stored.";
}

function ChangeDetails({ log, actorNames }: { log: ActivityLog; actorNames: Record<string, string> }) {
  const changes = getChanges(log, actorNames);
  const hasSnapshot = Boolean(log.before_data || log.after_data);
  if (!hasSnapshot || changes.length === 0) {
    return <p className="activity-no-diff">{activitySummary(log, actorNames)}</p>;
  }
  return (
    <details className="activity-change-details">
      <summary><span>{changes.length} {changes.length === 1 ? "change" : "changes"}</span><span className="activity-details-hint">View exact changes</span></summary>
      <div className="activity-change-list">
        {changes.map((change) => (
          <div className={`activity-change-row activity-change-row--${change.kind}`} key={change.key}>
            <strong>{change.label}</strong>
            <div><span className="activity-change-from">{change.from}</span><span className="activity-change-arrow">→</span><span className="activity-change-to">{change.to}</span></div>
          </div>
        ))}
      </div>
    </details>
  );
}


export default function ActivityLogsPage() {
  const activityQuery = useQuery({
    queryKey: queryKeys.activityLogs,
    queryFn: async () => {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from("activity_logs")
        .select("id, actor_id, action, entity_type, entity_id, before_data, after_data, occurred_at")
        .order("occurred_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as ActivityLog[];
      const actorIds = [...new Set(rows.map((row) => row.actor_id).filter((id): id is string => Boolean(id)))];
      let names: Record<string, string> = {};
      if (actorIds.length) {
        const { data: profiles, error: profileError } = await client
          .from("profiles")
          .select("id, display_name, username")
          .in("id", actorIds);
        if (profileError) throw profileError;
        names = Object.fromEntries(((profiles ?? []) as ActorProfile[]).map((profile) => [
          profile.id,
          profile.display_name?.trim() || profile.username?.trim() || "User",
        ]));
      }
      return { logs: rows, actors: names };
    },
  });
  const logs = activityQuery.data?.logs ?? [];
  const actors = activityQuery.data?.actors ?? {};
  const loading = activityQuery.isPending;
  const errorMessage = activityQuery.isError ? "We couldn't load activity records. Please try again." : "";
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [actionFilter, setActionFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);


  const actions = useMemo(() => [...new Set(logs.map((log) => log.action))].sort(), [logs]);
  const entities = useMemo(() => [...new Set(logs.map((log) => log.entity_type))].sort(), [logs]);
  // Build searchable text only when the underlying activity data changes,
  // rather than rebuilding strings for every keystroke/filter update.
  const indexedLogs = useMemo(() => logs.map((log) => {
    const actorName = log.actor_id ? actors[log.actor_id] ?? "User" : "System";
    return {
      log,
      searchable: [actorName, log.action, log.entity_type, log.entity_id ?? "", activitySummary(log, actors)].join(" ").toLocaleLowerCase(),
    };
  }), [logs, actors]);

  const filteredLogs = useMemo(() => {
    const query = debouncedSearch.trim().toLocaleLowerCase();
    const now = new Date();
    return indexedLogs.filter(({ log, searchable }) => {
      if (query && !searchable.includes(query)) return false;
      if (actionFilter !== "all" && log.action !== actionFilter) return false;
      if (entityFilter !== "all" && log.entity_type !== entityFilter) return false;
      if (dateFilter !== "all") {
        const date = new Date(log.occurred_at);
        const days = dateFilter === "today" ? 1 : dateFilter === "7" ? 7 : 30;
        const start = new Date(now);
        start.setDate(start.getDate() - (days - 1));
        start.setHours(0, 0, 0, 0);
        if (date < start) return false;
      }
      return true;
    }).map(({ log }) => log);
  }, [indexedLogs, debouncedSearch, actionFilter, entityFilter, dateFilter]);

  const paginatedLogs = filteredLogs.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => setPage(1), [debouncedSearch, actionFilter, entityFilter, dateFilter]);

  function clearFilters() {
    setSearch(""); setActionFilter("all"); setEntityFilter("all"); setDateFilter("all");
  }

  return (
    <div className="page-container activity-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>Activity Logs</h1>
          <p className="muted">A simple record of actions performed across SCAG.</p>
        </div>
        <div className="activity-total"><strong>{filteredLogs.length}</strong><span>activities shown</span></div>
      </div>

      {errorMessage && <ErrorState message={errorMessage} onRetry={() => void activityQuery.refetch()} retrying={activityQuery.isFetching} />}

      <section className="activity-filter-panel scag-component-pop-in" aria-label="Activity filters">
        <div className="activity-search-wrap">
          <label htmlFor="activity-search">Search activity</label>
          <input id="activity-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, action, module or reference…" />
        </div>
        <div className="activity-filter-field">
          <label htmlFor="activity-date">Date</label>
          <Select id="activity-date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>
            <option value="all">All time</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
          </Select>
        </div>
        <div className="activity-filter-field">
          <label htmlFor="activity-action">Action</label>
          <Select id="activity-action" value={actionFilter} onChange={(event) => setActionFilter(event.target.value)}>
            <option value="all">All actions</option>{actions.map((action) => <option key={action} value={action}>{readable(action)}</option>)}
          </Select>
        </div>
        <div className="activity-filter-field">
          <label htmlFor="activity-entity">Module</label>
          <Select id="activity-entity" value={entityFilter} onChange={(event) => setEntityFilter(event.target.value)}>
            <option value="all">All modules</option>{entities.map((entity) => <option key={entity} value={entity}>{readable(entity)}</option>)}
          </Select>
        </div>
        <button type="button" className="activity-clear" onClick={clearFilters}>Clear filters</button>
      </section>

      <section className="activity-table-card activity-log-card scag-component-pop-in" aria-label="Activity records">
        <div className="activity-table-scroll">
          <table className="activity-table">
            <thead><tr><th>Date &amp; time</th><th>User</th><th>Activity</th><th>Module</th><th>Change summary</th><th>Reference</th></tr></thead>
            <tbody>
              {loading ? Array.from({ length: 7 }, (_, row) => <tr key={`activity-skeleton-${row}`} aria-hidden="true">{Array.from({ length: 6 }, (_, col) => <td key={col}><Skeleton width={col === 2 ? "78%" : "55%"} height={13} /></td>)}</tr>) : filteredLogs.length === 0 ? <tr><td colSpan={6} className="activity-empty">No matching activities. Try changing your filters.</td></tr> : paginatedLogs.map((log) => (
                <tr key={String(log.id)}>
                  <td><span className="activity-date">{new Date(log.occurred_at).toLocaleDateString()}</span><small className="activity-time">{new Date(log.occurred_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></td>
                  <td><span className="activity-user">{log.actor_id ? actors[log.actor_id] ?? "User" : "System"}</span></td>
                  <td><span className="activity-action">{readable(log.action)}</span></td>
                  <td><span className="activity-module">{log.entity_type === "school_students" ? "Students" : readable(log.entity_type)}</span></td>
                  <td><ChangeDetails log={log} actorNames={actors} /></td>
                  <td><span className="activity-reference" title={log.entity_id ?? "No linked record"}>{shortReference(log.entity_id)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="activity-mobile-list" aria-label="Activity timeline">
          {loading ? Array.from({ length: 4 }, (_, index) => <div className="activity-mobile-card" key={`activity-mobile-skeleton-${index}`}><Skeleton width="45%" height={14} /><Skeleton width="75%" height={14} /><Skeleton width="55%" height={12} /></div>) : paginatedLogs.map((log) => (
            <article className="activity-mobile-card" key={`mobile-${String(log.id)}`}>
              <div className="activity-mobile-card__top"><span className="activity-action">{readable(log.action)}</span><time dateTime={log.occurred_at}>{new Date(log.occurred_at).toLocaleDateString()} · {new Date(log.occurred_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>
              <strong>{log.actor_id ? actors[log.actor_id] ?? "User" : "System"}</strong>
              <span className="activity-mobile-card__module">{log.entity_type === "school_students" ? "Students" : readable(log.entity_type)}</span>
              <ChangeDetails log={log} actorNames={actors} />
              {log.entity_id && <small className="activity-reference">Reference {shortReference(log.entity_id)}</small>}
            </article>
          ))}
          {!loading && filteredLogs.length === 0 && <p className="activity-mobile-empty">No matching activities. Try changing your filters.</p>}
        </div>
        <footer className="activity-table-footer"><span>Newest activities appear first</span></footer>
      </section>
      <TablePagination total={filteredLogs.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
    </div>
  );
}
