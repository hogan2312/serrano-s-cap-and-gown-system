import type { CSSProperties, ReactNode } from "react";
import type { Page } from "../../types/navigation";

export type MobileTabId = "home" | "schools" | "finance" | "calendar" | "more";

interface MobileBottomNavProps {
  activeTab: MobileTabId;
  canReadFinance: boolean;
  onSelectTab: (tab: MobileTabId) => void;
}

const ICONS: Record<MobileTabId, ReactNode> = {
  home: <path d="M4 11.5 12 5l8 6.5M6.5 10v9h11v-9" />,
  schools: <path d="M3 9.5 12 5l9 4.5-9 4.5-9-4.5ZM7 12v4.5c3 2.5 7 2.5 10 0V12M21 9.5V15" />,
  finance: <path d="M8 20V4h4.5a4.5 4.5 0 0 1 0 9H8M5 7.5h14M5 10.5h14" />,
  calendar: <path d="M5 6h14v14H5zM5 10.5h14M9 3.5V7M15 3.5V7" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.2" />,
};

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
            <svg className="scag-mobile-nav-icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[tab.id]}</svg>
            <span className="scag-mobile-nav-label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
