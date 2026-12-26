import { useState } from "react";
import { useAppSettings } from "../../hooks/useAppSettings";
import { AnimatedTabs } from "../../components/ui/AnimatedTabs";
import { ErrorState, PageSkeleton } from "../../components/ui/AsyncState";
import { GeneralTab } from "./GeneralTab";
import { BusinessTab } from "./BusinessTab";
import { SecurityTab } from "./SecurityTab";
import { SystemInfoTab } from "./SystemInfoTab";

const TABS = [
  { id: "general", label: "General" },
  { id: "business", label: "Business" },
  { id: "security", label: "Security" },
  { id: "system", label: "System Info" },
];

export default function SystemSettingsPage() {
  const [tab, setTab] = useState("general");
  const settings = useAppSettings();
  const { general, business } = settings.data ?? {};

  return (
    <div className="page-container admin-module-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>System Settings</h1>
          <p className="muted">Manage SCAG’s global configuration.</p>
        </div>
      </div>
      <AnimatedTabs tabs={TABS} value={tab} onChange={setTab} label="Settings sections" />
      {settings.isPending ? <PageSkeleton bare variant="form" label="Loading settings" />
        : settings.isError || !general || !business ? (
          <ErrorState message={settings.error?.message ?? "Settings are not set up yet. Run the System Settings migration."} onRetry={() => void settings.refetch()} />
        ) : tab === "general" ? <GeneralTab key={general.updated_at} section={general} />
          : tab === "business" ? <BusinessTab key={business.updated_at} section={business} />
            : tab === "security" ? <SecurityTab />
              : <SystemInfoTab />}
    </div>
  );
}
