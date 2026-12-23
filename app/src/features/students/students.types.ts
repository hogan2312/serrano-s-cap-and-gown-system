// Domain and view-model types for the student directory feature.

export type AcademicYear = {
  id: string;
  name: string;
  year: number;
  is_current: boolean;
  archived_at: string | null;
};
export type School = {
  id: string;
  name: string;
  address: string | null;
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
  school: School;
};
export type Section = {
  id: string;
  school_year_id: string;
  name: string;
  archived_at: string | null;
};
export type Student = {
  id: string;
  school_section_id: string;
  full_name: string;
  gown_size: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};
export type ImportRow = {
  full_name: string;
  gown_size: string;
  row_number: number;
  errors: string[];
};
export type BatchStudentRow = { id: number; full_name: string; gown_size: string };

export type StudentsPageProps = {
  initialSchoolYearId?: string;
  initialSectionId?: string;
  embedded?: boolean;
  onBack?: () => void;
};

