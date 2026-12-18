import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "outline" | "danger" | "ghost";
type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children: ReactNode;
  loading?: boolean;
  loadingText?: string;
};

export function Button({
  variant = "primary",
  className = "",
  children,
  loading = false,
  loadingText = "Loading...",
  disabled,
  ...props
}: Props) {
  return (
    <button
      className={`ui-button ui-button--${variant} ${className}`.trim()}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <><span className="ui-button__spinner" aria-hidden="true" />{loadingText}</> : children}
    </button>
  );
}
