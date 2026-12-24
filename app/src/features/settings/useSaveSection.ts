import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNotifications } from "../../components/ui/ToastProvider";
import { settingsKey } from "../../hooks/useAppSettings";
import { errorText, rpc } from "./settings.api";

export function useSaveSection(key: "general" | "business", updatedAt: string) {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const [saving, setSaving] = useState(false);

  async function save(value: object) {
    setSaving(true);
    try {
      await rpc("save_system_settings", { p_key: key, p_value: value, p_expected_updated_at: updatedAt });
      notify("Settings saved.");
      await queryClient.invalidateQueries({ queryKey: settingsKey });
    } catch (error) {
      notify(errorText(error), { type: "danger" });
    } finally {
      setSaving(false);
    }
  }

  return { save, saving };
}
