import type { ReactNode } from "react";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";

type LoadingStateProps = { label?: string; rows?: number };
export function LoadingState({ label = "Loading content…", rows = 3 }: LoadingStateProps) {
  return (
    <div className="ui-state ui-state--loading" role="status" aria-live="polite" aria-label={label}>
      <span className="ui-state__sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div className="ui-state__skeleton-row" key={index} aria-hidden="true">
          <Skeleton width={index === 0 ? "42%" : "68%"} height={13} />
          <Skeleton width="18%" height={13} />
        </div>
      ))}
    </div>
  );
}


export { PageSkeleton } from "./PageSkeleton";

type EmptyStateProps = { title?: string; description?: string; action?: ReactNode; className?: string };
export function EmptyState({ title = "Nothing here yet", description, action, className = "" }: EmptyStateProps) {
  return (
    <div className={`ui-state ui-state--empty ${className}`.trim()} role="status">
      <span className="ui-state__empty-icon" aria-hidden="true">—</span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

type ErrorStateProps = { title?: string; message?: string; onRetry?: () => void; retrying?: boolean; className?: string };
export function ErrorState({ title = "We couldn’t load this information", message = "Check your connection and try again.", onRetry, retrying = false, className = "" }: ErrorStateProps) {
  return (
    <div className={`ui-state ui-state--error ${className}`.trim()} role="alert">
      <span className="ui-state__error-icon" aria-hidden="true">!</span>
      <strong>{title}</strong>
      <p>{message}</p>
      {onRetry && <Button type="button" variant="outline" onClick={onRetry} loading={retrying} loadingText="Retrying…">Try again</Button>}
    </div>
  );
}

type AsyncStateProps = {
  loading?: boolean;
  error?: unknown;
  isEmpty?: boolean;
  onRetry?: () => void;
  retrying?: boolean;
  loadingLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  children: ReactNode;
};
export function AsyncState({ loading, error, isEmpty, onRetry, retrying, loadingLabel, emptyTitle, emptyDescription, children }: AsyncStateProps) {
  if (loading) return <LoadingState label={loadingLabel} />;
  if (error) return <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={onRetry} retrying={retrying} />;
  if (isEmpty) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return <>{children}</>;
}
