import type { HTMLAttributes } from "react";

type Status = "active" | "inactive" | "pending" | "success" | "warning" | "danger" | "info";
type Props = HTMLAttributes<HTMLSpanElement> & {
  status: Status;
  children: string;
};

export function StatusBadge({ status, className = "", children, ...props }: Props) {
  return (
    <span className={`ui-status-badge ui-status-badge--${status} ${className}`.trim()} {...props}>
      {children}
    </span>
  );
}
