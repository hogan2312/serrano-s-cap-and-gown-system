import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { ErrorState, LoadingState } from "../../components/ui/AsyncState";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useNotifications } from "../../components/ui/ToastProvider";
import type { SettingsSection } from "../../hooks/useAppSettings";
import type { BusinessSettings, GownColor } from "../../lib/appConfig";
import { errorText, rpc } from "./settings.api";
import { useSaveSection } from "./useSaveSection";

type ListItem = { id: string; name: string; is_active: boolean };
type Lists = { payment_methods: ListItem[]; expense_categories: ListItem[] };
type Pending = { title: string; message: string; run: () => Promise<unknown> } | null;

export function BusinessTab({ section }: { section: SettingsSection<BusinessSettings> }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const [form, setForm] = useState(section.value);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [editing, setEditing] = useState<ListItem | null>(null);
  const { save, saving } = useSaveSection("business", section.updated_at);
  const lists = useQuery({ queryKey: ["config-lists"], queryFn: () => rpc<Lists>("get_config_lists") });
  const dirty = JSON.stringify(form) !== JSON.stringify(section.value);
  const set = <K extends keyof BusinessSettings>(key: K, value: BusinessSettings[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function toggleColor(color: GownColor, checked: boolean) {
    const colors = checked ? [...form.gown_colors, color] : form.gown_colors.filter((c) => c !== color);
    if (!colors.length) return;
    setForm({ ...form, gown_colors: colors, default_gown_color: colors.includes(form.default_gown_color) ? form.default_gown_color : colors[0] });
  }

  async function runChange(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      notify("Configuration updated.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["config-lists"] }),
        queryClient.invalidateQueries({ queryKey: ["table-rows", "payment_methods"] }),
        queryClient.invalidateQueries({ queryKey: ["table-rows", "expense_categories"] }),
      ]);
      return true;
    } catch (error) {
      notify(errorText(error), { type: "danger" });
      return false;
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  const saveCategory = (id: string | null, name: string, active: boolean) =>
    rpc("save_expense_category", { p_id: id, p_name: name, p_active: active });

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    if (await runChange(() => saveCategory(null, newCategory, true))) setNewCategory("");
  }

  async function renameCategory(event: FormEvent) {
    event.preventDefault();
    if (editing && await runChange(() => saveCategory(editing.id, editing.name, editing.is_active))) setEditing(null);
  }

  const toggle = (item: ListItem, action: () => Promise<unknown>) => setPending({
    title: `${item.is_active ? "Disable" : "Enable"} ${item.name}?`,
    message: item.is_active
      ? "It will no longer be offered for new records. Existing records are kept."
      : "It will be offered for new records again.",
    run: action,
  });

  return (
    <div className="admin-stack">
      <form className="admin-stack" onSubmit={(event) => { event.preventDefault(); setConfirming(true); }}>
        <Card className="admin-card">
          <h2>Defaults for new school setups</h2>
          <p className="muted">Pre-fills the school form. Existing schools are not changed.</p>
          <div className="admin-grid">
            <FormField label="Gown classification" htmlFor="set-class">
              <Select value={form.default_classification} onChange={(e) => set("default_classification", e.target.value as BusinessSettings["default_classification"])}>
                <option value="ANY">Any</option><option value="OLD">Old</option><option value="NEW">New</option>
              </Select>
            </FormField>
            <FormField label="Graduation level" htmlFor="set-level">
              <Select value={form.default_graduation_level} onChange={(e) => set("default_graduation_level", e.target.value as BusinessSettings["default_graduation_level"])}>
                <option value="KINDER">Kinder</option><option value="GRADE_6">Grade 6 – Elementary</option><option value="GRADE_12">Grade 12 – SHS</option>
              </Select>
            </FormField>
            <FormField label="Default gown color" htmlFor="set-color">
              <Select value={form.default_gown_color} onChange={(e) => set("default_gown_color", e.target.value as GownColor)}>
                {form.gown_colors.map((color) => <option key={color} value={color}>{color === "BLACK" ? "Black" : "White"}</option>)}
              </Select>
            </FormField>
          </div>
          <h3>Available gown colors</h3>
          <div className="admin-checks">
            {(["BLACK", "WHITE"] as const).map((color) => (
              <label className="admin-check" key={color}>
                <input type="checkbox" checked={form.gown_colors.includes(color)} onChange={(e) => toggleColor(color, e.target.checked)} />
                <span><strong>{color === "BLACK" ? "Black" : "White"}</strong></span>
              </label>
            ))}
          </div>
          <div className="admin-actions">
            <Button type="button" variant="outline" disabled={!dirty || saving} onClick={() => setForm(section.value)}>Discard changes</Button>
            <Button type="submit" disabled={!dirty} loading={saving} loadingText="Saving…">Save defaults</Button>
          </div>
        </Card>
      </form>

      {lists.isPending ? <LoadingState label="Loading lists…" /> : lists.isError ? (
        <ErrorState message={lists.error.message} onRetry={() => void lists.refetch()} />
      ) : (
        <div className="admin-columns">
          <Card className="admin-card">
            <h2>Payment methods</h2>
            <p className="muted">GCash and Cash. At least one stays enabled.</p>
            <ul className="admin-list">
              {lists.data.payment_methods.map((method) => (
                <li key={method.id}>
                  <strong>{method.name}</strong>
                  <StatusBadge status={method.is_active ? "active" : "inactive"}>{method.is_active ? "Enabled" : "Disabled"}</StatusBadge>
                  <Button variant="outline" disabled={busy} onClick={() => toggle(method, () => rpc("set_payment_method_active", { p_id: method.id, p_active: !method.is_active }))}>
                    {method.is_active ? "Disable" : "Enable"}
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="admin-card">
            <h2>Expense categories</h2>
            <form className="admin-inline" onSubmit={(event) => void addCategory(event)}>
              <Input aria-label="New expense category" placeholder="New category name" value={newCategory} maxLength={60} required onChange={(e) => setNewCategory(e.target.value)} />
              <Button type="submit" disabled={busy}>Add</Button>
            </form>
            <ul className="admin-list">
              {lists.data.expense_categories.map((category) => editing?.id === category.id ? (
                <li key={category.id}>
                  <form className="admin-inline" onSubmit={(event) => void renameCategory(event)}>
                    <Input aria-label="Category name" value={editing.name} maxLength={60} required autoFocus onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                    <Button type="submit" disabled={busy}>Save</Button>
                    <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                  </form>
                </li>
              ) : (
                <li key={category.id}>
                  <strong>{category.name}</strong>
                  <StatusBadge status={category.is_active ? "active" : "inactive"}>{category.is_active ? "Enabled" : "Disabled"}</StatusBadge>
                  <Button variant="ghost" disabled={busy} onClick={() => setEditing(category)}>Rename</Button>
                  <Button variant="outline" disabled={busy} onClick={() => toggle(category, () => saveCategory(category.id, category.name, !category.is_active))}>
                    {category.is_active ? "Disable" : "Enable"}
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      <Card className="admin-card">
        <h2>Managed in their own modules</h2>
        <p className="muted">School rental prices, academic years and inventory classifications stay where their records live.</p>
        <div className="admin-actions admin-actions--start">
          <Button variant="outline" onClick={() => navigate("/schools")}>Schools &amp; academic years</Button>
          <Button variant="outline" onClick={() => navigate("/inventory")}>Inventory</Button>
        </div>
      </Card>

      <ConfirmDialog open={confirming} title="Save business defaults?" message="New school setups will start with these values. The change is recorded in the activity log."
        confirmLabel="Save" onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void save(form); }} />
      <ConfirmDialog open={Boolean(pending)} title={pending?.title ?? ""} message={pending?.message ?? ""} loading={busy}
        onCancel={() => setPending(null)} onConfirm={() => pending && void runChange(pending.run)} />
    </div>
  );
}
