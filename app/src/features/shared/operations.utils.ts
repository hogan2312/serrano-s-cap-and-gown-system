import { getSupabaseClient } from "../../lib/supabase";

export type Row = Record<string, any>;
export const db = () => getSupabaseClient();
export const money = (n: any) => `₱${Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const dateText = (v: any) => v ? new Date(v).toLocaleDateString() : "—";
export type SchoolYearOption = Row & { legacy_id: string; school_year_id: string; student_count: number };

/**
 * Reads the current school setup (school_years + school_sections + school_students)
 * and resolves its linked rental/calendar id in school_academic_years.
 * The legacy id is required by existing rentals, prices and calendar foreign keys.
 */
export async function loadSchoolYearOptions(): Promise<{ rows: SchoolYearOption[]; error: string }> {
  const client = db();
  const [yearResult, legacyResult] = await Promise.all([
    client.from("school_years")
      .select("id,school_id,academic_year_id,graduation_level,gown_classification,gown_color,rental_price,schools(name),academic_years(name,is_current,archived_at)")
      .is("archived_at", null)
      .order("created_at", { ascending: false }),
    client.from("school_academic_years")
      .select("id,school_id,academic_year_id")
      .is("archived_at", null),
  ]);
  if (yearResult.error) return { rows: [], error: `School-year assignments: ${yearResult.error.message}` };
  if (legacyResult.error) return { rows: [], error: `Rental school-year links: ${legacyResult.error.message}` };

  const currentYears = yearResult.data ?? [];
  if (!currentYears.length) return { rows: [], error: "" };
  const schoolYearIds = currentYears.map((row: any) => row.id);
  const sectionResult = await client.from("school_sections")
    .select("id,school_year_id")
    .in("school_year_id", schoolYearIds)
    .is("archived_at", null);
  if (sectionResult.error) return { rows: [], error: `School sections: ${sectionResult.error.message}` };

  const sections = sectionResult.data ?? [];
  const sectionIds = sections.map((row: any) => row.id);
  let studentRows: any[] = [];
  if (sectionIds.length) {
    const studentResult = await client.from("school_students")
      .select("id,school_section_id")
      .in("school_section_id", sectionIds)
      .is("archived_at", null);
    if (studentResult.error) return { rows: [], error: `Registered students: ${studentResult.error.message}` };
    studentRows = studentResult.data ?? [];
  }

  const legacyByKey = new Map<string, string>((legacyResult.data ?? []).map((row: any): [string, string] => [`${row.school_id}:${row.academic_year_id}`, row.id]));
  const sectionCount = new Map<string, number>();
  for (const section of sections) sectionCount.set(section.school_year_id, 0);
  for (const student of studentRows) sectionCount.set(student.school_section_id, (sectionCount.get(student.school_section_id) ?? 0) + 1);
  const studentCountByYear = new Map<string, number>();
  for (const section of sections) studentCountByYear.set(section.school_year_id, (studentCountByYear.get(section.school_year_id) ?? 0) + (sectionCount.get(section.id) ?? 0));

  const rows = currentYears.flatMap((row: any) => {
    const legacyId = legacyByKey.get(`${row.school_id}:${row.academic_year_id}`);
    if (!legacyId) return [];
    return [{
      ...row,
      id: legacyId,
      legacy_id: legacyId,
      school_year_id: row.id,
      student_count: studentCountByYear.get(row.id) ?? 0,
    }];
  });
  const unmapped = currentYears.length - rows.length;
  return {
    rows,
    error: unmapped ? `${unmapped} school-year assignment(s) are not linked to the rental/calendar records yet. Apply the included school-year sync migration, then refresh.` : "",
  };
}

