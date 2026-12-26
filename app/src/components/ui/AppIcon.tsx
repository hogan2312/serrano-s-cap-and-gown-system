import type { ReactNode } from "react";

const ICONS = {
  "dashboard": <><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></>,
  "home": <><path d="M3 11 12 3.5l9 7.5M5.5 9.5V20h13V9.5M10 20v-6h4v6"/></>,
  "schools": <><path d="M3 21h18M5 21V10l7-5 7 5v11M10 21v-5h4v5M12 10h.01"/></>,
  "students": <><path d="M2.5 9 12 4.5 21.5 9 12 13.5 2.5 9ZM6.5 11v5c3 2.8 8 2.8 11 0v-5M21.5 9v6"/></>,
  "inventory": <><path d="M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5 9-5M12 13v8"/></>,
  "calendar": <><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></>,
  "reports": <><path d="M4 4v16h16M8.5 16v-5M13 16V7M17.5 16v-3"/></>,
  "finance": <><path d="M8 20V4h4.5a4.5 4.5 0 0 1 0 9H8M5 7.5h14M5 10.5h14"/></>,
  "employees": <><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.3a6.5 6.5 0 0 1 3.5 5.7"/></>,
  "salary-setup": <><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></>,
  "payroll": <><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 12h.01M18 12h.01"/></>,
  "salary-advances": <><circle cx="8" cy="8" r="5"/><path d="M13 16h8M17.5 12.5 21 16l-3.5 3.5M8 5.5v5"/></>,
  "users": <><circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 10-6.3M18 13.5l3 1.2v2.6c0 1.8-1.4 3.1-3 3.7-1.6-.6-3-1.9-3-3.7v-2.6l3-1.2Z"/></>,
  "activity": <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>,
  "settings": <><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/></>,
  "backups": <><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></>,
  "payment": <><path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 0 12-3v3M16.5 13.5h.01"/></>,
  "expense": <><path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V3ZM8.5 8h7M8.5 12h7M8.5 16h4"/></>,
  "more": <><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.2"/></>,
} satisfies Record<string, ReactNode>;

export type AppIconName = keyof typeof ICONS;

/** Line icon for menus and quick actions. Always paired with a text label. */
export function AppIcon({ name, className }: { name: AppIconName; className?: string }) {
  return (
    <svg className={`app-icon${className ? ` ${className}` : ""}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}
