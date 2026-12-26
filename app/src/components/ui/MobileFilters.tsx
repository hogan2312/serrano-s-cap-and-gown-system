import { useId, useState, type ReactNode } from "react";

/**
 * Tucks secondary filters behind one button on phones and tablets.
 * On desktop both wrappers use display: contents, so the layout is unchanged.
 */
export function MobileFilters({ activeCount = 0, children }: { activeCount?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  return (
    <div className={`mobile-filters${open ? " is-open" : ""}`}>
      <button type="button" className="mobile-filters__toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>
        Filters
        {activeCount > 0 && <span className="mobile-filters__count">{activeCount}</span>}
      </button>
      <div className="mobile-filters__body" id={bodyId}>{children}</div>
    </div>
  );
}
