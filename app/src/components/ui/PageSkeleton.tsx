import { Skeleton } from "./Skeleton";

export type SkeletonVariant = "home" | "records" | "stats" | "list" | "menu" | "form" | "calendar" | "report" | "cards" | "table";

type Props = {
  variant?: SkeletonVariant;
  label?: string;
  /** Leave out the title block when the page has already drawn its own. */
  bare?: boolean;
};

const times = (count: number) => Array.from({ length: count }, (_, index) => index);

function Rows({ count }: { count: number }) {
  return (
    <div className="page-skeleton__rows">
      {times(count).map((i) => (
        <div className="page-skeleton__row" key={i}>
          <div><Skeleton width={i % 2 ? "52%" : "68%"} height={14} /><Skeleton width={i % 2 ? "38%" : "30%"} height={11} /></div>
          <Skeleton width={56} height={14} />
        </div>
      ))}
    </div>
  );
}

function Tiles({ count }: { count: number }) {
  return (
    <div className="page-skeleton__tiles">
      {times(count).map((i) => <div key={i}><Skeleton width="55%" height={11} /><Skeleton width="72%" height={20} /></div>)}
    </div>
  );
}

function Body({ variant }: { variant: SkeletonVariant }) {
  switch (variant) {
    case "home":
      return (
        <>
          <Skeleton height={48} />
          <div className="page-skeleton__actions">{times(4).map((i) => <div key={i}><Skeleton width={46} height={46} /><Skeleton width={52} height={9} /></div>)}</div>
          <Rows count={1} />
          <Rows count={3} />
        </>
      );
    case "stats": return <><Skeleton height={46} /><Tiles count={4} /><Rows count={4} /></>;
    case "records":
    case "cards": return <><Skeleton height={46} /><Rows count={5} /></>;
    case "menu": return <Rows count={6} />;
    case "form": return <><Skeleton height={46} />{times(4).map((i) => <div className="page-skeleton__field" key={i}><Skeleton width="30%" height={11} /><Skeleton height={44} /></div>)}</>;
    case "calendar": return <><Skeleton height={46} /><div className="page-skeleton__calendar">{times(35).map((i) => <Skeleton key={i} height={44} />)}</div></>;
    case "report": return <><Skeleton height={44} /><Skeleton height={44} /><Rows count={4} /></>;
    default: return <><Skeleton height={44} /><Rows count={6} /></>;
  }
}

/** Placeholder in the shape of the page it stands in for, so content lands where the eye already is. */
export function PageSkeleton({ variant = "list", label = "Loading page", bare = false }: Props) {
  return (
    <section className={`page-skeleton page-skeleton--${variant}`} role="status" aria-label={label} aria-busy="true">
      <span className="ui-state__sr-only">{label}</span>
      {!bare && variant !== "home" && <div className="page-skeleton__heading"><Skeleton width="48%" height={26} /></div>}
      <Body variant={variant} />
    </section>
  );
}
