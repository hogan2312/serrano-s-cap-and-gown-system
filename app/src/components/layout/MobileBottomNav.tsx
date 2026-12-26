import type { CSSProperties } from "react";
import type { Page } from "../../types/navigation";
import { AppIcon } from "../ui/AppIcon";

export type MobileTabId = "home" | "schools" | "finance" | "calendar" | "more";

interface MobileBottomNavProps {
  activeTab: MobileTabId;
  canReadFinance: boolean;
  onSelectTab: (tab: MobileTabId) => void;
}

const MOBILE_TABS: Array<{ id: MobileTabId; label: string; requiresFinance?: boolean }> = [
  { id: "home", label: "Home" },
  { id: "schools", label: "Schools" },
  { id: "finance", label: "Finance", requiresFinance: true },
  { id: "calendar", label: "Calendar" },
  { id: "more", label: "More" },
];

export function pageToMobileTab(page: Page): MobileTabId {
  switch (page) {
    case "dashboard": return "home";
    case "schools":
    case "students": return "schools";
    case "finance": return "finance";
    case "calendar": return "calendar";
    default: return "more";
  }
}

export function MobileBottomNav({ activeTab, canReadFinance, onSelectTab }: MobileBottomNavProps) {
  const visibleTabs = MOBILE_TABS.filter((tab) => !tab.requiresFinance || canReadFinance);
  return (
    <nav className="scag-mobile-bottom-nav" aria-label="Primary navigation" style={{ "--scag-nav-count": visibleTabs.length } as CSSProperties}>
      <span
        className="scag-mobile-nav-indicator"
        aria-hidden="true"
        style={{ "--scag-active-index": Math.max(0, visibleTabs.findIndex((tab) => tab.id === activeTab)) } as CSSProperties}
      />
      {visibleTabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button key={tab.id} type="button" className={`scag-mobile-nav-item${active ? " is-active" : ""}`}
            onClick={() => onSelectTab(tab.id)} aria-current={active ? "page" : undefined}>
            <AppIcon name={tab.id} className="scag-mobile-nav-icon" />
            <span className="scag-mobile-nav-label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
