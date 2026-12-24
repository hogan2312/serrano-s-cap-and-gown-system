// Pure defaults and error formatting for school management.
import type { SchoolForm } from "./schools.types";
import { getAppConfig } from "../../lib/appConfig";

// Getters so each new form picks up the current System Settings defaults.
export const emptySchoolForm: SchoolForm = {
  name: "",
  address: "",
  contact_person: "",
  contact_number: "",
  get gown_classification() { return getAppConfig().business.default_classification; },
  get gown_color() { return getAppConfig().business.default_gown_color; },
  get graduation_level() { return getAppConfig().business.default_graduation_level; },
  rental_price: "",
};

export function errorMessage(error: unknown) {
  if (error && typeof error === "object") {
    const value = error as {
      message?: string;
      code?: string;
      details?: string;
      hint?: string;
    };
    return [
      value.message,
      value.code ? `Code: ${value.code}` : "",
      value.details,
      value.hint ? `Hint: ${value.hint}` : "",
    ]
      .filter(Boolean)
      .join(" — ");
  }
  return typeof error === "string" ? error : "An unexpected error occurred.";
}

