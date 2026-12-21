import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Props = {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  showCloseButton?: boolean;
  closeOnEscape?: boolean;
  role?: "dialog" | "alertdialog";
  describedBy?: string;
  closeOnBackdrop?: boolean;
  preventClose?: boolean;
};

const EXIT_DURATION_MS = 210;
const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  size = "md",
  showCloseButton = true,
  closeOnEscape = true,
  role = "dialog",
  describedBy,
  closeOnBackdrop = true,
  preventClose = false,
}: Props) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  const closingRef = useRef(false);
  const [present, setPresent] = useState(open);
  const [closing, setClosing] = useState(false);
  onCloseRef.current = onClose;

  // Keep the dialog mounted briefly after its owner sets open=false so the
  // exit animation can finish before the portal is removed.
  useEffect(() => {
    if (open) {
      closingRef.current = false;
      setClosing(false);
      setPresent(true);
      return;
    }

    if (!present) return;
    closingRef.current = true;
    setClosing(true);
    const timeout = window.setTimeout(() => {
      setPresent(false);
      setClosing(false);
      closingRef.current = false;
    }, EXIT_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [open, present]);

  useEffect(() => {
    if (!present) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    requestAnimationFrame(() => {
      if (closingRef.current) return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const firstFocusable = dialog.querySelector<HTMLElement>(FOCUSABLE);
      (firstFocusable ?? dialog).focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && closeOnEscape && !preventClose && !closingRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab" || closingRef.current) return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
        .filter((element) => element.offsetParent !== null);

      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      previouslyFocused?.focus();
    };
  }, [present, closeOnEscape, preventClose]);

  if (!present) return null;

  return createPortal(
    <div
      className="ui-modal-backdrop"
      data-state={closing ? "closing" : "open"}
      aria-hidden={closing ? "true" : undefined}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && closeOnBackdrop && !preventClose && !closingRef.current) {
          onCloseRef.current();
        }
      }}
    >
      <section
        ref={dialogRef}
        className={`ui-modal ui-modal--${size}`}
        data-state={closing ? "closing" : "open"}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy || (description ? descriptionId : undefined)}
        aria-hidden={closing ? "true" : undefined}
        tabIndex={-1}
      >
        <header className="ui-modal__header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          {showCloseButton ? (
            <button
              type="button"
              className="ui-modal__close"
              aria-label="Close dialog"
              onClick={onClose}
              disabled={preventClose || closing}
            >
              ×
            </button>
          ) : null}
        </header>
        <div className="ui-modal__body">{children}</div>
      </section>
    </div>,
    document.body,
  );
}
