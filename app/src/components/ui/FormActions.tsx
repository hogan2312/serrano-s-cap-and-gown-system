import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  align?: "start" | "end" | "between";
  className?: string;
};

/** Consistent action row for forms and modal footers. */
export function FormActions({ children, align = "end", className = "" }: Props) {
  return <div className={`ui-form-actions ui-form-actions--${align} ${className}`.trim()}>{children}</div>;
}
