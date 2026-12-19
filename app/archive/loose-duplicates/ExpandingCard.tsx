import { useState, type ReactNode } from "react";

type Props = {
  header: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
};

export function ExpandingCard({ header, children, defaultOpen = false, className = "" }: Props) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`scag-expanding-card${open ? " scag-expanding-card--open" : ""} ${className}`.trim()}>
      <button
        type="button"
        className="scag-expanding-card__trigger"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        {header}
      </button>
      <div className="scag-expanding-card__panel" aria-hidden={!open}>
        <div className="scag-expanding-card__inner">{children}</div>
      </div>
    </div>
  );
}
