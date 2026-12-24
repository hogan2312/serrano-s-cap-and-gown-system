import type { ActivityLog } from "../../../types/permissions";
import { activitySummary, getChanges, type ActorNames } from "../activity.utils";

type ActivityChangeDetailsProps = {
  log: ActivityLog;
  actorNames: ActorNames;
};

/** Responsive field-level change summary for an activity record. */
export function ActivityChangeDetails({ log, actorNames }: ActivityChangeDetailsProps) {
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
