import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabaseClient, supabase } from "../lib/supabase";
import { getAppConfig, setAppConfig, type BusinessSettings, type GeneralSettings } from "../lib/appConfig";

export type SettingsSection<T> = { value: T; updated_at: string };
export type AllSettings = {
  general?: SettingsSection<GeneralSettings>;
  business?: SettingsSection<BusinessSettings>;
  backup?: SettingsSection<{ retention_days: number }>;
};

export const settingsKey = ["app-settings"] as const;

/** Loads settings for signed-in users and applies them to the formatting helpers. */
export function useAppSettings() {
  const query = useQuery({
    queryKey: settingsKey,
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc("get_app_settings");
      if (error) throw error;
      const settings = (data ?? {}) as AllSettings;
      setAppConfig({ general: settings.general?.value, business: settings.business?.value });
      return settings;
    },
  });
  const appName = query.data?.general?.value.app_name ?? getAppConfig().general.app_name;
  useEffect(() => { document.title = appName; }, [appName]);
  return query;
}

/** Name and logo only; also works before sign-in. */
export function useBranding() {
  const query = useQuery({
    queryKey: ["app-settings", "branding"],
    enabled: Boolean(supabase),
    retry: false,
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc("get_public_branding");
      if (error) throw error;
      return data as Pick<GeneralSettings, "app_name" | "tagline" | "logo"> | null;
    },
  });
  const fallback = getAppConfig().general;
  return {
    app_name: query.data?.app_name || fallback.app_name,
    tagline: query.data?.tagline ?? fallback.tagline,
    logo: query.data?.logo || "",
  };
}
