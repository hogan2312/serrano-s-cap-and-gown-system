import { useState, type ChangeEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { useNotifications } from "../../components/ui/ToastProvider";
import type { SettingsSection } from "../../hooks/useAppSettings";
import type { GeneralSettings } from "../../lib/appConfig";
import emblem from "../../assets/serranos-emblem.webp";
import { useSaveSection } from "./useSaveSection";

export function GeneralTab({ section }: { section: SettingsSection<GeneralSettings> }) {
  const [form, setForm] = useState(section.value);
  const [confirming, setConfirming] = useState(false);
  const { save, saving } = useSaveSection("general", section.updated_at);
  const { notify } = useNotifications();
  const set = <K extends keyof GeneralSettings>(key: K, value: GeneralSettings[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const dirty = JSON.stringify(form) !== JSON.stringify(section.value);

  function pickLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 200 * 1024) {
      notify("Use a PNG, JPG or WebP image under 200 KB.", { type: "danger" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set("logo", String(reader.result));
    reader.onerror = () => notify("That image could not be read.", { type: "danger" });
    reader.readAsDataURL(file);
  }

  return (
    <form className="admin-stack" onSubmit={(event) => { event.preventDefault(); setConfirming(true); }}>
      <Card className="admin-card">
        <h2>Branding</h2>
        <p className="muted">Shown on the sign-in screen, sidebar and header.</p>
        <div className="admin-grid">
          <FormField label="Application name" htmlFor="set-name" required>
            <Input value={form.app_name} maxLength={80} required onChange={(e) => set("app_name", e.target.value)} />
          </FormField>
          <FormField label="Tagline" htmlFor="set-tagline">
            <Input value={form.tagline} maxLength={120} onChange={(e) => set("tagline", e.target.value)} />
          </FormField>
        </div>
        <div className="admin-logo">
          <img src={form.logo || emblem} alt="Current logo" />
          <label className="ui-button ui-button--outline">
            Upload logo
            <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={pickLogo} />
          </label>
          {form.logo && <Button type="button" variant="ghost" onClick={() => set("logo", "")}>Use default</Button>}
        </div>
      </Card>

      <Card className="admin-card">
        <h2>Display preferences</h2>
        <p className="muted">How dates, times and amounts appear for everyone.</p>
        <div className="admin-grid">
          <FormField label="Date format" htmlFor="set-date">
            <Select value={form.date_format} onChange={(e) => set("date_format", e.target.value as GeneralSettings["date_format"])}>
              <option value="MDY">12/31/2026</option><option value="DMY">31/12/2026</option>
              <option value="YMD">2026-12-31</option><option value="LONG">Dec 31, 2026</option>
            </Select>
          </FormField>
          <FormField label="Time format" htmlFor="set-time">
            <Select value={form.time_format} onChange={(e) => set("time_format", e.target.value as GeneralSettings["time_format"])}>
              <option value="12h">12-hour (2:30 PM)</option><option value="24h">24-hour (14:30)</option>
            </Select>
          </FormField>
          <FormField label="Currency display" htmlFor="set-currency">
            <Select value={form.currency_display} onChange={(e) => set("currency_display", e.target.value as GeneralSettings["currency_display"])}>
              <option value="symbol">₱ 1,000</option><option value="code">PHP 1,000</option>
            </Select>
          </FormField>
          <FormField label="Decimal places" htmlFor="set-decimals">
            <Select value={String(form.currency_decimals)} onChange={(e) => set("currency_decimals", Number(e.target.value) as 0 | 2)}>
              <option value="2">Two (1,000.00)</option><option value="0">None (1,000)</option>
            </Select>
          </FormField>
        </div>
      </Card>

      <Card className="admin-card">
        <h2>Academic year behavior</h2>
        <label className="admin-check">
          <input type="checkbox" checked={form.copy_previous_year} onChange={(e) => set("copy_previous_year", e.target.checked)} />
          <span><strong>Copy the previous year by default</strong><small>When creating an academic year, pre-select the latest year’s schools and sections to copy.</small></span>
        </label>
      </Card>

      <div className="admin-actions">
        <Button type="button" variant="outline" disabled={!dirty || saving} onClick={() => setForm(section.value)}>Discard changes</Button>
        <Button type="submit" disabled={!dirty} loading={saving} loadingText="Saving…">Save general settings</Button>
      </div>
      <ConfirmDialog open={confirming} title="Save general settings?" message="These changes apply to everyone who uses SCAG and are recorded in the activity log."
        confirmLabel="Save" onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void save(form); }} />
    </form>
  );
}
