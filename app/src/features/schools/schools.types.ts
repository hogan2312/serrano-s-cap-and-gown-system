// Domain and form types for school and academic-year management.

export type AcademicYear = {
  id: string;
  year: number;
  name: string;
  is_current: boolean;
  archived_at: string | null;
};
export type School = {
  id: string;
  name: string;
  address: string | null;
  contact_person: string | null;
  contact_number: string | null;
  archived_at: string | null;
};
export type SchoolYear = {
  id: string;
  school_id: string;
  academic_year_id: string;
  gown_classification: "OLD" | "NEW" | "ANY";
  gown_color: "BLACK" | "WHITE";
  graduation_level: "KINDER" | "GRADE_6" | "GRADE_12";
  archived_at: string | null;
  rental_price: number | null;
  school: School;
};
export type SchoolSection = {
  id: string;
  school_year_id: string;
  name: string;
  archived_at: string | null;
};
export type ConfirmationRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  variant: "primary" | "danger";
  onConfirm: () => Promise<void> | void;
};

export type SchoolForm = {
  name: string;
  address: string;
  contact_person: string;
  contact_number: string;
  gown_classification: "OLD" | "NEW" | "ANY";
  gown_color: "BLACK" | "WHITE";
  graduation_level: "KINDER" | "GRADE_6" | "GRADE_12";
  rental_price: string;
};

const emptySchoolForm: SchoolForm = {
  name: "",
  address: "",
  contact_person: "",
  contact_number: "",
  gown_classification: "ANY",
  gown_color: "BLACK",
  graduation_level: "GRADE_12",
  rental_price: "",
};

