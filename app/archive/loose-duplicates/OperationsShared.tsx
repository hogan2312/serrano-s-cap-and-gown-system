import type { QueryKey } from "@tanstack/react-query";
import { useSupabaseQuery } from "../../hooks/useSupabaseQuery";
import { Children, isValidElement, useEffect, useMemo, useState } from "react";
import type { ReactNode, InputHTMLAttributes, SelectHTMLAttributes } from "react";
import { getSupabaseClient } from "../../lib/supabase";
import { Select as CustomSelect } from "../../components/ui/Select";
import { queryKeys } from "../../lib/query/queryKeys";
import { TablePagination } from "../../components/ui/TablePagination";

export type Row = Record<string, any>;
export const db = () => getSupabaseClient();
export const money = (n: any) => `₱${Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const dateText = (v: any) => v ? new Date(v).toLocaleDateString() : "—";
export function useRows(table: string, select = "*", orderField?: string) {
  const queryKey: QueryKey = queryKeys.tableRows(table, select, orderField);
  const query = useSupabaseQuery<Row[]>(queryKey, async () => {
    const allRows: Row[] = [];
    const pageSize = 1000;
    let offset = 0;
    while (true) {
      let request = db().from(table).select(select).range(offset, offset + pageSize - 1);
      if (orderField) request = request.order(orderField, { ascending: false });
      const { data, error } = await request;
      if (error) throw error;
      const page = (data || []) as Row[];
      allRows.push(...page);
      if (page.length < pageSize) break;
      offset += pageSize;
    }
    return allRows;
  });

  return {
    rows: query.data ?? [],
    loading: query.isPending,
    error: query.error?.message ?? "",
    refresh: () => query.refetch(),
  };
}

export function PageHead({ title, subtitle, action }: {title:string;subtitle:string;action?:ReactNode}) { return <header className="ui-page-header"><div className="ui-page-header__copy"><p className="eyebrow">SCAG MANAGEMENT</p><h1>{title}</h1><p className="muted">{subtitle}</p></div>{action ? <div className="ui-page-header__actions">{action}</div> : null}</header>; }
export function Field({label,children}:{label:string;children:ReactNode}) { return <label className="ui-form-field"><span>{label}</span>{children}</label>; }
export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) { return <input className="ui-input" {...props}/>; }
export function SelectInput({children,...props}:SelectHTMLAttributes<HTMLSelectElement>) { return <CustomSelect className="ui-select" {...props}>{children}</CustomSelect>; }
export function Table({headers,children,pageSize: initialPageSize=10}:{headers:string[];children:ReactNode;pageSize?:number}) {
  const [page,setPage] = useState(1);
  const [pageSize,setPageSize] = useState(initialPageSize);
  const rows = useMemo(() => Children.toArray(children), [children]);
  const totalPages = Math.max(1,Math.ceil(rows.length/pageSize));
  useEffect(() => { setPage(current => Math.min(current,totalPages)); },[totalPages]);
  const visibleRows = rows.slice((page-1)*pageSize,page*pageSize);
  return <section className="ops-table-section">
    <div className="ops-table-wrap" role="region" aria-label="Data table" tabIndex={0}>
      <table className="ops-table"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.length ? visibleRows : <tr><td colSpan={headers.length} className="ops-no-records">No records found.</td></tr>}</tbody>
      </table>
    </div>
    <div className="ops-table-mobile-cards" aria-label="Records">
      {rows.length ? visibleRows.map((row, index) => {
        const cells = isValidElement(row) ? Children.toArray((row.props as { children?: ReactNode }).children).map((cell) => {
          // Table rows contain <td> elements. Reuse only their contents in the
          // mobile card layout; rendering a <td> inside a <div> is invalid HTML.
          if (isValidElement(cell) && typeof cell.type === "string" && cell.type.toLowerCase() === "td") {
            return (cell.props as { children?: ReactNode }).children ?? "—";
          }
          if (isValidElement(cell) && typeof cell.type === "string" && cell.type.toLowerCase() === "th") {
            return (cell.props as { children?: ReactNode }).children ?? "—";
          }
          return cell;
        }) : [];
        return <article className="ops-table-mobile-card" key={isValidElement(row) ? String(row.key ?? index) : index}>
          {headers.map((header, cellIndex) => <div className={`ops-table-mobile-field${cellIndex === headers.length - 1 ? " ops-table-mobile-field--actions" : ""}`} key={`${header}-${cellIndex}`}>
            <span className="ops-table-mobile-label">{header}</span>
            <div className="ops-table-mobile-value">{cells[cellIndex] ?? "—"}</div>
          </div>)}
        </article>;
      }) : <div className="ops-table-mobile-empty">No records found.</div>}
    </div>
    <TablePagination total={rows.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size)=>{setPageSize(size);setPage(1);}} />
  </section>;
}
export function Notice({children}:{children:ReactNode}) { return <p className="ops-notice">{children}</p>; }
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

export function useCurrentUser() { const [id,setId]=useState(""); useEffect(()=>{ let active=true; void db().auth.getUser().then(({data})=>{if(active)setId(data.user?.id||"");}); return ()=>{active=false;}; },[]); return id; }

