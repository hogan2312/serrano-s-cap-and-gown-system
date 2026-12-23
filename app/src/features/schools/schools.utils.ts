// Pure defaults and error formatting for school management.
import type { SchoolForm } from "./schools.types";

export const emptySchoolForm: SchoolForm = {
  name: "",
  address: "",
  contact_person: "",
  contact_number: "",
  gown_classification: "ANY",
  gown_color: "BLACK",
  graduation_level: "GRADE_12",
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

