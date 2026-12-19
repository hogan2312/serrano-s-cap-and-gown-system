import type { HTMLAttributes } from "react";

type SkeletonProps = HTMLAttributes<HTMLSpanElement> & { width?: string | number; height?: string | number; rounded?: boolean };

export function Skeleton({ width, height, rounded = false, className = "", style, ...props }: SkeletonProps) {
  return <span aria-hidden="true" className={`ui-skeleton ${rounded ? "ui-skeleton--rounded" : ""} ${className}`.trim()} style={{ width, height, ...style }} {...props} />;
}
