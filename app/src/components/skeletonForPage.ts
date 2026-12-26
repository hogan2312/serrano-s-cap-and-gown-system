import type { Page } from "../types/navigation";
import type { SkeletonVariant } from "./ui/PageSkeleton";

export function skeletonForPage(page: Page): SkeletonVariant {
  switch (page) {
    case "dashboard": return "home";
    case "finance":
    case "payroll":
    case "inventory":
    case "backups": return "stats";
    case "calendar": return "calendar";
    case "settings":
    case "salary-setup": return "form";
    case "reports": return "report";
    case "more": return "menu";
    default: return "records";
  }
}
