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


export function PageSkeleton({ variant = "table", label = "Loading page" }: { variant?: "table" | "calendar" | "report" | "cards"; label?: string }) {
  return (
    <section className={`page-skeleton page-skeleton--${variant}`} role="status" aria-label={label} aria-busy="true">
      <span className="ui-state__sr-only">{label}</span>
      <div className="page-skeleton__heading"><Skeleton width="34%" height={25} /><Skeleton width="58%" height={12} /></div>
      {variant === "calendar" ? (
        <><div className="page-skeleton__toolbar"><Skeleton width="32%" height={38} /><Skeleton width="22%" height={38} /></div><div className="page-skeleton__calendar">{Array.from({length: 35}, (_,i)=><Skeleton key={i} height={58} />)}</div></>
      ) : variant === "cards" ? (
        <div className="page-skeleton__cards">{Array.from({length:6},(_,i)=><div key={i}><Skeleton width="45%" height={18}/><Skeleton width="75%" height={12}/><Skeleton width="90%" height={12}/></div>)}</div>
      ) : (
        <><div className="page-skeleton__toolbar"><Skeleton width="28%" height={38}/><Skeleton width="18%" height={38}/></div><div className="page-skeleton__table">{Array.from({length:7},(_,i)=><div key={i}>{Array.from({length:variant === "report" ? 4 : 6},(_,j)=><Skeleton key={j} width={`${j===0?72:42+(j*7)%35}%`} height={13}/>)}</div>)}</div></>
      )}
    </section>
  );
}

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
