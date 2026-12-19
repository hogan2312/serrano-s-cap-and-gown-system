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

function studentChangeSummary(log: ActivityLog) {
  if (log.entity_type !== "school_students") return "—";
  const before = log.before_data ?? {};
  const after = log.after_data ?? {};
  const beforeName = typeof before.full_name === "string" ? before.full_name : "";
  const afterName = typeof after.full_name === "string" ? after.full_name : "";
  const beforeSize = typeof before.gown_size === "string" ? before.gown_size : "";
  const afterSize = typeof after.gown_size === "string" ? after.gown_size : "";
  if (log.action === "insert") {
    return [afterName, afterSize ? `Gown size ${afterSize}` : ""].filter(Boolean).join(" · ") || "Student added";
  }
  if (log.action === "archive") return afterName || beforeName ? `${afterName || beforeName} archived` : "Student archived";
  if (log.action === "restore") return afterName || beforeName ? `${afterName || beforeName} restored` : "Student restored";
  const changes: string[] = [];
  if (beforeSize && afterSize && beforeSize !== afterSize) changes.push(`Gown size ${beforeSize} → ${afterSize}`);
  if (beforeName && afterName && beforeName !== afterName) changes.push(`Name ${beforeName} → ${afterName}`);
  return changes.join(" · ") || (afterName || beforeName || "Student record updated");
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
      searchable: [actorName, log.action, log.entity_type, log.entity_id ?? "", studentChangeSummary(log)].join(" ").toLocaleLowerCase(),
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

      <section className="activity-filter-panel" aria-label="Activity filters">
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

      <section className="activity-table-card" aria-label="Activity records">
        <div className="activity-table-scroll">
          <table className="activity-table">
            <thead><tr><th>Date &amp; time</th><th>User</th><th>Activity</th><th>Module</th><th>Details</th><th>Reference</th></tr></thead>
            <tbody>
              {loading ? Array.from({ length: 7 }, (_, row) => <tr key={`activity-skeleton-${row}`} aria-hidden="true">{Array.from({ length: 6 }, (_, col) => <td key={col}><Skeleton width={col === 2 ? "78%" : "55%"} height={13} /></td>)}</tr>) : filteredLogs.length === 0 ? <tr><td colSpan={6} className="activity-empty">No matching activities. Try changing your filters.</td></tr> : paginatedLogs.map((log) => (
                <tr key={String(log.id)}>
                  <td><span className="activity-date">{new Date(log.occurred_at).toLocaleDateString()}</span><small className="activity-time">{new Date(log.occurred_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></td>
                  <td><span className="activity-user">{log.actor_id ? actors[log.actor_id] ?? "User" : "System"}</span></td>
                  <td><span className="activity-action">{readable(log.action)}</span></td>
                  <td><span className="activity-module">{log.entity_type === "school_students" ? "Students" : readable(log.entity_type)}</span></td>
                  <td><span className="activity-details">{studentChangeSummary(log)}</span></td>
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
              {studentChangeSummary(log) !== "—" && <p>{studentChangeSummary(log)}</p>}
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
