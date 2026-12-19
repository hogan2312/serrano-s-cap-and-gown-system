import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useMagnetic } from "../../hooks/useMagnetic";

type Variant = "primary" | "secondary" | "outline" | "danger" | "ghost";
type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children: ReactNode;
  loading?: boolean;
  loadingText?: string;
  magnetic?: boolean;
};

export function Button({
  variant = "primary",
  className = "",
  children,
  loading = false,
  loadingText = "Loading...",
  disabled,
  magnetic = false,
  onPointerMove,
  onPointerLeave,
  ...props
}: Props) {
  const mag = useMagnetic(magnetic && !disabled && !loading);

  return (
    <button
      ref={mag.ref}
      className={`ui-button ui-button--${variant} ${className}`.trim()}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading ? "true" : undefined}
      onPointerMove={(e) => {
        mag.onPointerMove(e);
        onPointerMove?.(e);
      }}
      onPointerLeave={(e) => {
        mag.onPointerLeave();
        onPointerLeave?.(e);
      }}
      {...props}
    >
      {loading ? (
        <>
          <span className="ui-button__spinner" aria-hidden="true" />
          {loadingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}
