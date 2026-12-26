/** Runtime values from System Settings, readable by plain formatting helpers. */
export type GownColor = "BLACK" | "WHITE";

export type GeneralSettings = {
  app_name: string;
  tagline: string;
  logo: string;
  date_format: "MDY" | "DMY" | "YMD" | "LONG";
  time_format: "12h" | "24h";
  currency_display: "symbol" | "code";
  currency_decimals: 0 | 2;
  copy_previous_year: boolean;
};

export type BusinessSettings = {
  default_classification: "OLD" | "NEW" | "ANY";
  gown_colors: GownColor[];
  default_gown_color: GownColor;
  default_graduation_level: "KINDER" | "GRADE_6" | "GRADE_12";
};

export type AppConfig = { general: GeneralSettings; business: BusinessSettings };

/** Served from the public folder; an uploaded logo in Settings takes priority. */
export const DEFAULT_LOGO = "/favicon.png";
export const DEFAULT_APP_NAME = "Serrano's Cap and Gown";

export const defaultConfig: AppConfig = {
  general: {
    app_name: DEFAULT_APP_NAME, tagline: "Cap & Gown Management", logo: "",
    date_format: "MDY", time_format: "12h", currency_display: "symbol", currency_decimals: 2,
    copy_previous_year: true,
  },
  business: {
    default_classification: "ANY", gown_colors: ["BLACK", "WHITE"],
    default_gown_color: "BLACK", default_graduation_level: "GRADE_12",
  },
};

let current: AppConfig = defaultConfig;
export const getAppConfig = () => current;

export function setAppConfig(next: { general?: Partial<GeneralSettings>; business?: Partial<BusinessSettings> }) {
  current = {
    general: { ...defaultConfig.general, ...next.general },
    business: { ...defaultConfig.business, ...next.business },
  };
}

export function formatMoney(value: unknown) {
  const { currency_display, currency_decimals } = current.general;
  const number = Number(value || 0);
  const amount = Math.abs(number).toLocaleString("en-PH", {
    minimumFractionDigits: currency_decimals, maximumFractionDigits: currency_decimals,
  });
  return `${number < 0 ? "-" : ""}${currency_display === "code" ? "PHP " : "₱"}${amount}`;
}

function toDate(value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T12:00:00`);
  return new Date(value as string | number | Date);
}

export function formatDate(value: unknown) {
  if (!value) return "—";
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  const style = current.general.date_format;
  if (style === "LONG") return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return style === "YMD" ? `${y}-${m}-${d}` : style === "DMY" ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
}

export function formatTime(value: unknown) {
  if (!value) return "—";
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: current.general.time_format === "12h" });
}

export const formatDateTime = (value: unknown) => (value ? `${formatDate(value)} · ${formatTime(value)}` : "—");
