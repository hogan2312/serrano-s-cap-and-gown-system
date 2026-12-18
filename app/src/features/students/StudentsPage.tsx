import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ChangeEvent, FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DataTable } from "../../components/ui/DataTable";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Toast } from "../../components/ui/Toast";
import { usePermissions } from "../../hooks/usePermissions";
import { PageSkeleton } from "../../components/ui/AsyncState";
import { getSupabaseClient } from "../../lib/supabase";
import { queryKeys } from "../../lib/query/queryKeys";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
type AcademicYear = {
  id: string;
  name: string;
  year: number;
  is_current: boolean;
  archived_at: string | null;
};
type School = {
  id: string;
  name: string;
  address: string | null;
  archived_at: string | null;
};
type SchoolYear = {
  id: string;
  school_id: string;
  academic_year_id: string;
  gown_classification: "OLD" | "NEW" | "ANY";
  gown_color: "BLACK" | "WHITE";
  graduation_level: "KINDER" | "GRADE_6" | "GRADE_12";
  archived_at: string | null;
  school: School;
};
type Section = {
  id: string;
  school_year_id: string;
  name: string;
  archived_at: string | null;
};
type Student = {
  id: string;
  school_section_id: string;
  full_name: string;
  gown_size: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};
type ImportRow = {
  full_name: string;
  gown_size: string;
  row_number: number;
  errors: string[];
};
type BatchStudentRow = { id: number; full_name: string; gown_size: string }
function messageOf(error: unknown) {
  if (error && typeof error === "object" && "message" in error)
    return String((error as { message: unknown }).message);
  return typeof error === "string" ? error : "An unexpected error occurred.";
}
const graduationLabel = (level: SchoolYear["graduation_level"]) =>
  level === "KINDER"
    ? "Kinder"
    : level === "GRADE_6"
      ? "Grade 6 · Elementary"
      : "Grade 12 · SHS";
function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ] ?? char,
  );
}

export default function StudentsPage() {
  const db = getSupabaseClient();
  const queryClient = useQueryClient();
  const { hasPermission, loading: permissionLoading } = usePermissions();
  const canManage =
    hasPermission("operations.manage") ||
    hasPermission("system.manage_configuration");
  const [years, setYears] = useState<AcademicYear[]>([]),
    [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]),
    [sections, setSections] = useState<Section[]>([]),
    [students, setStudents] = useState<Student[]>([]);
  const [studentTotal, setStudentTotal] = useState(0);
  const [studentPage, setStudentPage] = useState(1);
  const [studentPageSize, setStudentPageSize] = useState(10);
  const [studentLoading, setStudentLoading] = useState(false);
  const [existingStudentNames, setExistingStudentNames] = useState<Set<string>>(new Set());
  const [sectionCounts, setSectionCounts] = useState<Record<string, number>>(
      {},
    ),
    [studentCounts, setStudentCounts] = useState<Record<string, number>>({}),
    [sectionStudentCounts, setSectionStudentCounts] = useState<
      Record<string, number>
    >({});
  const [selectedYearId, setSelectedYearId] = useState(""),
    [selectedSchoolYear, setSelectedSchoolYear] = useState<SchoolYear | null>(
      null,
    ),
    [selectedSection, setSelectedSection] = useState<Section | null>(null);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [sizeFilter, setSizeFilter] = useState("ALL"),
    [showArchived, setShowArchived] = useState(false),
    [labelsMenuOpen, setLabelsMenuOpen] = useState(false),
    [openStudentActionId, setOpenStudentActionId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    id: number;
    text: string;
    type: "success" | "danger";
  } | null>(null);
  const [sectionModal, setSectionModal] = useState(false),
    [sectionName, setSectionName] = useState(""),
    [editingSection, setEditingSection] = useState<Section | null>(null),
    [sectionToArchive, setSectionToArchive] = useState<Section | null>(null);
  const [studentModal, setStudentModal] = useState(false),
    [editingStudent, setEditingStudent] = useState<Student | null>(null),
    [studentName, setStudentName] = useState(""),
    [gownSize, setGownSize] = useState("");
  const [importOpen, setImportOpen] = useState(false),
    [importSource, setImportSource] = useState<"EXCEL" | "IMAGE">("EXCEL"),
    [previewRows, setPreviewRows] = useState<ImportRow[]>([]),
    [importFileName, setImportFileName] = useState("");
  const [batchOpen, setBatchOpen] = useState(false),
    [batchRows, setBatchRows] = useState<BatchStudentRow[]>([
      { id: 1, full_name: "", gown_size: "" },
      { id: 2, full_name: "", gown_size: "" },
      { id: 3, full_name: "", gown_size: "" },
    ]);
  const notify = (text: string, type: "success" | "danger" = "success") =>
    setNotice({ id: Date.now() + Math.random(), text, type });
  const debouncedSearch = useDebouncedValue(search);
  useEffect(() => { setStudentPage(1); }, [debouncedSearch, sizeFilter, showArchived]);
  const selectedYear = years.find((year) => year.id === selectedYearId) ?? null;
  const normalizedStudentSearch = debouncedSearch.trim().toLocaleLowerCase();
  const activeSchoolYears = useMemo(
    () =>
      schoolYears.filter(
        (row) =>
          row.academic_year_id === selectedYearId &&
          (showArchived || (!row.archived_at && !row.school.archived_at)),
      ),
    [schoolYears, selectedYearId, showArchived],
  );
  const visibleSections = useMemo(
    () => sections.filter((section) => showArchived || !section.archived_at),
    [sections, showArchived],
  );
  const visibleStudents = students;

  const loadSetup = useCallback(async () => {
    setLoading(true);
    try {
      await queryClient.invalidateQueries({ queryKey: queryKeys.students.directorySetup });
      const [yr, sch, links, sectionRows] = await queryClient.fetchQuery({
        queryKey: queryKeys.students.directorySetup,
        staleTime: 30_000,
        queryFn: () => Promise.all([
          db.from("academic_years").select("id,name,year,is_current,archived_at").order("year", { ascending: false }),
          db.from("schools").select("id,name,address,archived_at").order("name"),
          db.from("school_years").select("id,school_id,academic_year_id,gown_classification,gown_color,graduation_level,archived_at").order("created_at", { ascending: false }),
          db.from("school_sections").select("id,school_year_id,archived_at"),
        ]),
      });
      if (yr.error) throw yr.error;
      if (sch.error) throw sch.error;
      if (links.error) throw links.error;
      if (sectionRows.error) throw sectionRows.error;
      const schoolMap = new Map(
        ((sch.data ?? []) as School[]).map((school) => [school.id, school]),
      );
      setYears((yr.data ?? []) as AcademicYear[]);
      setSchoolYears(
        (links.data ?? []).flatMap((link) => {
          const school = schoolMap.get(link.school_id);
          return school ? [{ ...link, school }] : [];
        }) as SchoolYear[],
      );
      const sectionMap: Record<string, number> = {};
      const sectionIdToYear = new Map<string, string>();
      (sectionRows.data ?? []).forEach((section) => {
        if (!section.archived_at) {
          sectionMap[section.school_year_id] =
            (sectionMap[section.school_year_id] ?? 0) + 1;
          sectionIdToYear.set(section.id, section.school_year_id);
        }
      });
      // Fetch aggregate counts only; never download every student just to count them.
      const activeSectionIds = [...sectionIdToYear.keys()];
      const countResults = await Promise.all(activeSectionIds.map(async (sectionId) => {
        const { count, error } = await db
          .from("school_students")
          .select("id", { count: "exact", head: true })
          .eq("school_section_id", sectionId)
          .is("archived_at", null);
        if (error) throw error;
        return { sectionId, count: count ?? 0 };
      }));
      const studentMap: Record<string, number> = {};
      const bySection: Record<string, number> = {};
      countResults.forEach(({ sectionId, count }) => {
        const yearLink = sectionIdToYear.get(sectionId);
        if (yearLink) {
          studentMap[yearLink] = (studentMap[yearLink] ?? 0) + count;
          bySection[sectionId] = count;
        }
      });
      setSectionCounts(sectionMap);
      setStudentCounts(studentMap);
      setSectionStudentCounts(bySection);
      setSelectedYearId(
        (current) =>
          current ||
          (yr.data ?? []).find((year) => year.is_current && !year.archived_at)
            ?.id ||
          (yr.data ?? []).find((year) => !year.archived_at)?.id ||
          "",
      );
    } catch (error) {
      notify(`Unable to load school directory. ${messageOf(error)}`, "danger");
    } finally {
      setLoading(false);
    }
  }, [db, queryClient]);
  useEffect(() => {
    void loadSetup();
  }, [loadSetup]);

  const loadSections = useCallback(
    async (schoolYearId: string) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.students.sections(schoolYearId) });
      const data = await queryClient.fetchQuery({
        queryKey: queryKeys.students.sections(schoolYearId),
        staleTime: 30_000,
        queryFn: async () => {
          const { data, error } = await db.from("school_sections").select("id,school_year_id,name,archived_at").eq("school_year_id", schoolYearId).order("name");
          if (error) throw error;
          return (data ?? []) as Section[];
        },
      });
      setSections(data);
    },
    [db, queryClient],
  );
  const loadStudents = useCallback(
    async (sectionId: string, requestedPage = studentPage) => {
      setStudentLoading(true);
      try {
        await queryClient.invalidateQueries({ queryKey: queryKeys.students.records(sectionId) });
        const from = (requestedPage - 1) * studentPageSize;
        const to = from + studentPageSize - 1;
        const queryKey = [...queryKeys.students.records(sectionId), requestedPage, studentPageSize, normalizedStudentSearch, sizeFilter, showArchived] as const;
        const result = await queryClient.fetchQuery({
          queryKey,
          staleTime: 30_000,
          queryFn: async () => {
            let query = db
              .from("school_students")
              .select("id,school_section_id,full_name,gown_size,archived_at,created_at,updated_at", { count: "exact" })
              .eq("school_section_id", sectionId)
              .order("full_name", { ascending: true })
              .range(from, to);
            if (!showArchived) query = query.is("archived_at", null);
            if (normalizedStudentSearch) query = query.ilike("full_name", `%${normalizedStudentSearch.replace(/[%,]/g, "\\$&")}%`);
            if (sizeFilter !== "ALL") query = query.eq("gown_size", sizeFilter);
            const { data, count, error } = await query;
            if (error) throw error;
            return { rows: (data ?? []) as Student[], total: count ?? 0 };
          },
        });
        setStudents(result.rows);
        setStudentTotal(result.total);
        const lastPage = Math.max(1, Math.ceil(result.total / studentPageSize));
        if (requestedPage > lastPage) setStudentPage(lastPage);
      } finally {
        setStudentLoading(false);
      }
    },
    [db, queryClient, studentPage, studentPageSize, normalizedStudentSearch, sizeFilter, showArchived],
  );
  useEffect(() => {
    if (!selectedSection) return;
    void loadStudents(selectedSection.id, studentPage).catch((error) =>
      notify(`Unable to load students. ${messageOf(error)}`, "danger"),
    );
  }, [selectedSection, studentPage, studentPageSize, normalizedStudentSearch, sizeFilter, showArchived, loadStudents]);
  async function openSchool(schoolYear: SchoolYear) {
    setSelectedSchoolYear(schoolYear);
    setSelectedSection(null);
    setStudents([]);
    try {
      await loadSections(schoolYear.id);
    } catch (error) {
      notify(`Unable to load sections. ${messageOf(error)}`, "danger");
    }
  }
  function openSectionForm(section?: Section) {
    setEditingSection(section ?? null);
    setSectionName(section?.name ?? "");
    setSectionModal(true);
  }

  async function saveSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSchoolYear || !sectionName.trim()) return;
    setBusy(true);
    try {
      if (editingSection) {
        const { error } = await db.from("school_sections").update({ name: sectionName.trim() }).eq("id", editingSection.id);
        if (error) throw error;
        await loadSections(selectedSchoolYear.id);
        setSectionModal(false);
        notify("Section updated.");
        return;
      }

      // Create the section and immediately continue to its student roster.
      const { data: createdSection, error } = await db
        .from("school_sections")
        .insert({ school_year_id: selectedSchoolYear.id, name: sectionName.trim() })
        .select("id,school_year_id,name,archived_at")
        .single();
      if (error) throw error;
      await loadSections(selectedSchoolYear.id);
      const newSection = createdSection as Section;
      setSelectedSection(newSection);
      setStudentPage(1);
      setSearch("");
      setSizeFilter("ALL");
      setShowArchived(false);
      setBatchRows([
        { id: Date.now(), full_name: "", gown_size: "" },
        { id: Date.now() + 1, full_name: "", gown_size: "" },
        { id: Date.now() + 2, full_name: "", gown_size: "" },
      ]);
      setSectionModal(false);
      setBatchOpen(true);
      notify("Section created. You can now encode its students.");
    } catch (error) { notify(`Unable to save section. ${messageOf(error)}`, "danger"); }
    finally { setBusy(false); }
  }

  async function confirmArchiveSection() {
    if (!sectionToArchive || !selectedSchoolYear) return;
    setBusy(true);
    try {
      const archived = !sectionToArchive.archived_at;
      const { error } = await db.from("school_sections").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", sectionToArchive.id);
      if (error) throw error;
      await loadSections(selectedSchoolYear.id);
      setSectionToArchive(null);
      notify(archived ? "Section archived." : "Section restored.");
    } catch (error) { notify(`Unable to update section. ${messageOf(error)}`, "danger"); }
    finally { setBusy(false); }
  }

  async function openSection(section: Section) {
    setStudentPage(1);
    setSelectedSection(section);
  }
  function openStudentForm(student?: Student) {
    setEditingStudent(student ?? null);
    setStudentName(student?.full_name ?? "");
    setGownSize(student?.gown_size ?? "");
    setStudentModal(true);
  }

  async function saveStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !selectedSection ||
      !studentName.trim() ||
      !/^\d+$/.test(gownSize.trim()) ||
      Number(gownSize) < 10 || Number(gownSize) > 70
    ) {
      notify(!studentName.trim() ? "Enter the student's full name." : "Gown size must be a whole number from 10 to 70.", "danger");
      return;
    }
    setBusy(true);
    try {
      if (editingStudent) {
        const { error } = await db
          .from("school_students")
          .update({ full_name: studentName.trim(), gown_size: gownSize.trim() })
          .eq("id", editingStudent.id);
        if (error) throw error;
      } else {
        const { error } = await db
          .from("school_students")
          .insert({
            school_section_id: selectedSection.id,
            full_name: studentName.trim(),
            gown_size: gownSize.trim(),
          });
        if (error) throw error;
      }
      setStudentModal(false);
      await loadStudents(selectedSection.id, studentPage);
      await loadSetup();
      notify(editingStudent ? "Student updated." : "Student added.");
    } catch (error) {
      notify(`Unable to save student. ${messageOf(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }
  async function archiveStudent(student: Student) {
    const restore = Boolean(student.archived_at);
    setBusy(true);
    try {
      const { data: user } = await db.auth.getUser();
      const { error } = await db
        .from("school_students")
        .update({
          archived_at: restore ? null : new Date().toISOString(),
          archived_by: restore ? null : (user.user?.id ?? null),
        })
        .eq("id", student.id);
      if (error) throw error;
      if (selectedSection) await loadStudents(selectedSection.id, studentPage);
      await loadSetup();
      notify(restore ? "Student restored." : "Student archived.");
    } catch (error) {
      notify(`Unable to update student. ${messageOf(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }

  async function fetchExistingStudentNames(sectionId: string) {
    const names = new Set<string>();
    const batchSize = 1000;
    for (let from = 0; ; from += batchSize) {
      const { data, error } = await db
        .from("school_students")
        .select("full_name")
        .eq("school_section_id", sectionId)
        .is("archived_at", null)
        .order("full_name")
        .range(from, from + batchSize - 1);
      if (error) throw error;
      (data ?? []).forEach((row) => names.add(String(row.full_name).trim().toLowerCase()));
      if (!data || data.length < batchSize) break;
    }
    return names;
  }
  function validateRows(rows: ImportRow[], current = existingStudentNames) {
    const seen = new Set<string>();
    return rows.map((row) => {
      const errors = [...row.errors],
        key = row.full_name.trim().toLowerCase();
      if (!row.full_name.trim()) errors.push("Missing student name");
      if (!row.gown_size.trim()) errors.push("Missing gown size");
      else if (
        !/^\d+$/.test(row.gown_size.trim()) ||
        Number(row.gown_size) < 10 || Number(row.gown_size) > 70
      )
        errors.push("Gown size must be a whole number from 10 to 70");
      if (key && current.has(key))
        errors.push("Student already exists in this section");
      if (key && seen.has(key)) errors.push("Duplicate name in uploaded list");
      if (key) seen.add(key);
      return { ...row, errors: [...new Set(errors)] };
    });
  }
  function normalizeRows(raw: unknown[][], current = existingStudentNames): ImportRow[] {
    const headerIndex = raw.findIndex((row) =>
        row.some((cell) =>
          /student\s*name|full\s*name|^name$/i.test(String(cell ?? "").trim()),
        ),
      ),
      start = headerIndex >= 0 ? headerIndex : 0;
    const headers = (raw[start] ?? []).map((cell) =>
        String(cell ?? "")
          .trim()
          .toLowerCase(),
      ),
      nameIndex = headers.findIndex((v) =>
        /student\s*name|full\s*name|^name$/.test(v),
      ),
      sizeIndex = headers.findIndex((v) => /gown\s*size|^size$/.test(v));
    return validateRows(
      raw
        .slice(start + 1)
        .map((row, index) => ({
          full_name: String(row[nameIndex >= 0 ? nameIndex : 0] ?? "").trim(),
          gown_size: String(row[sizeIndex >= 0 ? sizeIndex : 1] ?? "").trim(),
          row_number: start + index + 2,
          errors: [],
        }))
        .filter((row) => row.full_name || row.gown_size),
      current,
    );
  }
  async function handleExcel(file: File) {
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" }),
        sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("The workbook has no worksheets.");
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
      });
      const currentNames = selectedSection ? await fetchExistingStudentNames(selectedSection.id) : new Set<string>();
      setExistingStudentNames(currentNames);
      setPreviewRows(normalizeRows(rows, currentNames));
      setImportFileName(file.name);
      setImportSource("EXCEL");
    } catch (error) {
      notify(`Unable to read Excel file. ${messageOf(error)}`, "danger");
    }
  }
  async function handleImage(file: File) {
    setBusy(true);
    try {
      const { createWorker } = await import("tesseract.js"),
        worker = await createWorker("eng");
      try {
        const result = await worker.recognize(file);
        const lines: string[] = result.data.text
          .split(/\r?\n/)
          .map((line: string) => line.trim())
          .filter(Boolean);
        const parsed: ImportRow[] = [];
        lines.forEach((line: string, index: number) => {
          // Treat the final 1–3 digit number on a line as the gown size.
          // The preview lets the user correct OCR mistakes before saving.
          const size = line.match(/(?:^|\s)(\d+)\s*$/);
          if (!size) return;
          const name = line
            .slice(0, size.index)
            .replace(/^\s*\d+[.)-]?\s*/, "")
            .replace(/[|,:;\t]+/g, " ")
            .replace(/\s{2,}/g, " ")
            .trim();
          parsed.push({
            full_name: name,
            gown_size: size[1],
            row_number: index + 1,
            errors: [],
          });
        });
        if (!parsed.length)
          throw new Error(
            "No name-and-size rows were recognized. Try a clearer, straight-on image or use Excel import.",
          );
        const currentNames = selectedSection ? await fetchExistingStudentNames(selectedSection.id) : new Set<string>();
        setExistingStudentNames(currentNames);
        setPreviewRows(validateRows(parsed, currentNames));
        setImportFileName(file.name);
        setImportSource("IMAGE");
      } finally {
        await worker.terminate();
      }
    } catch (error) {
      notify(`Unable to extract roster text. ${messageOf(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }
  async function chooseImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (importSource === "IMAGE") await handleImage(file);
    else await handleExcel(file);
    event.target.value = "";
  }
  async function confirmImport() {
    if (!selectedSection) return;
    const valid = previewRows.filter((row) => !row.errors.length),
      invalid = previewRows.length - valid.length;
    if (!valid.length) {
      notify("There are no valid rows to import.", "danger");
      return;
    }
    setBusy(true);
    try {
      const { error } = await db.from("school_students").insert(
        valid.map((row) => ({
          school_section_id: selectedSection.id,
          full_name: row.full_name.trim(),
          gown_size: row.gown_size.trim(),
        })),
      );
      if (error) throw error;
      setPreviewRows([]);
      setImportFileName("");
      setImportOpen(false);
      await loadStudents(selectedSection.id, studentPage);
      await loadSetup();
      notify(`${valid.length} students imported${invalid ? `; ${invalid} invalid rows skipped` : ""}.`);
    } catch (error) {
      notify(`Import failed. ${messageOf(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }
  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([
        ["Student Name", "Gown Size"],
        ["Juan Dela Cruz", 28],
        ["Maria Santos", 30],
      ]),
      book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Students");
    XLSX.writeFile(book, "SCAG_Student_Import_Template.xlsx");
  }
  function labelDocument(rows: Student[]) {
    const school = escapeHtml(selectedSchoolYear?.school.name ?? "");
    const section = escapeHtml(selectedSection?.name ?? "");
    const pages = Array.from({ length: Math.ceil(rows.length / 20) }, (_, pageIndex) => {
      const pageStudents = rows.slice(pageIndex * 20, (pageIndex + 1) * 20);
      const cells = Array.from({ length: 20 }, (_, cellIndex) => {
        const student = pageStudents[cellIndex];
        if (!student) return "<td class=\"empty\"></td>";
        const number = pageIndex * 20 + cellIndex + 1;
        return `<td><article class="label">
          <div class="brand">SERRANO'S CAP AND GOWN</div>
          <div class="school">${school}</div>
          <div class="section">${section}</div>
          <div class="gown-color">${escapeHtml(selectedSchoolYear?.gown_color ?? "BLACK")} GOWN</div>
          <div class="student-name">${number}. ${escapeHtml(student.full_name)}</div>
          <div class="size-label"><span>GOWN SIZE</span><strong>${escapeHtml(student.gown_size)}</strong></div>
        </article></td>`;
      });
      const tableRows = Array.from({ length: 5 }, (_, rowIndex) =>
        `<tr>${cells.slice(rowIndex * 4, rowIndex * 4 + 4).join("")}</tr>`
      ).join("");
      return `<section class="sheet"><table><tbody>${tableRows}</tbody></table></section>`;
    }).join("");

    return `<!doctype html><html><head><meta charset="utf-8"><title>SCAG Student Labels</title>
      <style>
      @page{size:13in 8.5in landscape;margin:.25in}
      *{box-sizing:border-box}
      html,body{margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#17131c}
      .sheet{width:12.5in;height:8in;margin:0 auto;page-break-after:always;break-after:page;overflow:hidden}
      .sheet:last-child{page-break-after:auto;break-after:auto}
      table{width:100%;height:100%;border-collapse:collapse;table-layout:fixed}
      tr{height:20%}
      td{width:25%;height:20%;border:.25mm solid #777;padding:0 3mm;vertical-align:middle;overflow:hidden}
      .label{height:100%;width:100%;display:flex;flex-direction:column;justify-content:center;align-items:stretch;overflow:hidden;line-height:1.15}
      .brand,.school,.section,.gown-color{text-align:center}
      .brand{font-size:10pt;font-weight:800;letter-spacing:.35px;text-transform:uppercase;margin:0 0 2mm}
      .school{font-size:10pt;font-weight:700;margin:0 0 1mm}
      .section{font-size:10pt;margin:0 0 1mm}.gown-color{font-size:8pt;font-weight:700;letter-spacing:.3px;margin:0 0 3mm}
      .student-name{font-size:15pt;font-weight:800;text-align:left;overflow-wrap:anywhere;line-height:1.12;margin:0 0 3mm}
      .size-label{display:flex;align-items:baseline;justify-content:flex-start;gap:3mm;text-align:left;font-size:11pt;font-weight:700;letter-spacing:.2px;white-space:nowrap}
      .size-label strong{font-size:21pt;line-height:1;font-weight:900}
      @media screen{body{background:#e9e7eb;padding:12px}.sheet{background:#fff;margin:0 auto 12px;box-shadow:0 1px 5px #0002}}
      </style></head><body>${pages}</body></html>`;
  }

  function createLabelsPdf(rows: Student[]) {
    // Landscape long bond paper (13 x 8.5 inches), 4 columns x 5 rows per page.
    const pageW = 936, pageH = 612, marginX = 18, marginY = 18, cols = 4, rowsPerPage = 5;
    const cellW = (pageW - marginX * 2) / cols, cellH = (pageH - marginY * 2) / rowsPerPage;
    const safe = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    const text = (value: string, x: number, y: number, size: number, bold = false) =>
      `BT /${bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${safe(value)}) Tj ET\n`;
    const centered = (value: string, x: number, y: number, width: number, size: number, bold = false) => {
      const estimatedWidth = Math.min(value.length * size * (bold ? .55 : .51), width);
      return text(value, x + (width - estimatedWidth) / 2, y, size, bold);
    };
    const wrapName = (value: string, maxChars: number) => {
      const words = value.split(/\s+/);
      const lines: string[] = [];
      let line = "";
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (next.length > maxChars && line) { lines.push(line); line = word; }
        else line = next;
      }
      if (line) lines.push(line);
      return lines.length <= 2 ? lines : [lines[0], `${lines.slice(1).join(" ").slice(0, maxChars - 1)}…`];
    };

    const pageStreams: string[] = [];
    for (let offset = 0; offset < rows.length; offset += cols * rowsPerPage) {
      let stream = "0.72 G 0.55 w\n";
      const pageRows = rows.slice(offset, offset + cols * rowsPerPage);
      pageRows.forEach((student, index) => {
        const col = index % cols, row = Math.floor(index / cols);
        const x = marginX + col * cellW, y = pageH - marginY - (row + 1) * cellH;
        stream += `${x.toFixed(2)} ${y.toFixed(2)} ${cellW.toFixed(2)} ${cellH.toFixed(2)} re S\n`;
        const inset = 10;
        stream += centered("SERRANO'S CAP AND GOWN", x + inset, y + cellH - 25, cellW - inset * 2, 10, true);
        stream += centered((selectedSchoolYear?.school.name ?? ""), x + inset, y + cellH - 43, cellW - inset * 2, 9.5, true);
        stream += centered((selectedSection?.name ?? ""), x + inset, y + cellH - 58, cellW - inset * 2, 9.5, false);
        stream += centered(`${selectedSchoolYear?.gown_color ?? "BLACK"} GOWN`, x + inset, y + cellH - 72, cellW - inset * 2, 8, true);
        const nameLines = wrapName(`${offset + index + 1}. ${student.full_name}`, 27);
        stream += text(nameLines[0], x + inset, y + 34, 13, true);
        if (nameLines[1]) stream += text(nameLines[1], x + inset, y + 22, 11.5, true);
        stream += text("GOWN SIZE", x + inset, y + 10, 11, true);
        stream += text(String(student.gown_size), x + inset + 77, y + 7, 20, true);
      });
      pageStreams.push(stream);
    }
    const objects: string[] = [];
    const add = (body: string) => { objects.push(body); return objects.length; };
    const catalogId = add("");
    const pagesId = add("");
    const fontRegularId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    const fontBoldId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
    const pageIds: number[] = [];
    pageStreams.forEach((stream) => {
      const streamId = add(`<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}endstream`);
      const pageId = add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${streamId} 0 R >>`);
      pageIds.push(pageId);
    });
    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
    let pdf = "%PDF-1.4\n%SCAG\n";
    const offsets = [0];
    objects.forEach((object, index) => { offsets.push(new TextEncoder().encode(pdf).length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
    const xrefOffset = new TextEncoder().encode(pdf).length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return new Blob([pdf], { type: "application/pdf" });
  }
  async function fetchAllActiveStudents(sectionId: string) {
    const all: Student[] = [];
    const batchSize = 1000;
    for (let from = 0; ; from += batchSize) {
      const { data, error } = await db
        .from("school_students")
        .select("id,school_section_id,full_name,gown_size,archived_at,created_at,updated_at")
        .eq("school_section_id", sectionId)
        .is("archived_at", null)
        .order("full_name")
        .range(from, from + batchSize - 1);
      if (error) throw error;
      all.push(...((data ?? []) as Student[]));
      if (!data || data.length < batchSize) break;
    }
    return all;
  }
  async function downloadLabelsWord() {
    if (!selectedSection) return;
    try {
      const rows = await fetchAllActiveStudents(selectedSection.id);
      if (!rows.length) { notify("There are no active students to print.", "danger"); return; }
      const blob = new Blob(["\ufeff", labelDocument(rows)], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `SCAG_Student_Labels_${(selectedSection?.name ?? "Section").replace(/[^a-z0-9_-]+/gi, "_")}.doc`;
    anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { notify(`Unable to generate labels. ${messageOf(error)}`, "danger"); }
  }
  async function downloadLabelsPdf() {
    if (!selectedSection) return;
    try {
      const rows = await fetchAllActiveStudents(selectedSection.id);
      if (!rows.length) { notify("There are no active students to download.", "danger"); return; }
      const blob = createLabelsPdf(rows);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `SCAG_Student_Labels_${selectedSection.name.replace(/[^a-z0-9_-]+/gi, "_")}.pdf`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify(`PDF labels generated for ${rows.length} students.`);
    } catch (error) { notify(`Unable to generate PDF labels. ${messageOf(error)}`, "danger"); }
  }

  async function saveBatchStudents() {
    if (!selectedSection) return;
    const rows = batchRows.map((row) => ({
      full_name: row.full_name.trim(),
      gown_size: row.gown_size.trim(),
    })).filter((row) => row.full_name || row.gown_size);
    if (!rows.length) { notify("Add at least one student row.", "danger"); return; }
    const invalid = rows.find((row) => !row.full_name || !/^\d+$/.test(row.gown_size) || Number(row.gown_size) < 10 || Number(row.gown_size) > 70);
    if (invalid) { notify("Every row needs a student name and a whole-number gown size from 10 to 70.", "danger"); return; }
    const existing = await fetchExistingStudentNames(selectedSection.id);
    const seen = new Set<string>();
    for (const row of rows) {
      const key = row.full_name.toLowerCase();
      if (existing.has(key) || seen.has(key)) { notify(`Duplicate student name: ${row.full_name}`, "danger"); return; }
      seen.add(key);
    }
    setBusy(true);
    try {
      const { error } = await db.from("school_students").insert(rows.map((row) => ({ school_section_id: selectedSection.id, ...row })));
      if (error) throw error;
      setBatchOpen(false);
      setBatchRows([{ id: Date.now(), full_name: "", gown_size: "" }, { id: Date.now()+1, full_name: "", gown_size: "" }, { id: Date.now()+2, full_name: "", gown_size: "" }]);
      await loadStudents(selectedSection.id, studentPage);
      await loadSetup();
      notify(`${rows.length} students added successfully.`);
    } catch (error) { notify(`Unable to add students. ${messageOf(error)}`, "danger"); }
    finally { setBusy(false); }
  }

  const studentColumns = [
    {
      key: "name",
      header: "Student Name",
      render: (student: Student) => {
        const rowIndex = visibleStudents.findIndex((row) => row.id === student.id);
        const displayNumber = Math.max(1, (studentPage - 1) * studentPageSize + rowIndex + 1);
        return <strong><span className="students-number">{displayNumber}.</span> {student.full_name}</strong>;
      },
    },
    {
      key: "size",
      header: "Gown Size",
      render: (student: Student) => (
        <StatusBadge status="info">{student.gown_size}</StatusBadge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (student: Student) => (
        <div className="students-row-actions">
          <div className="students-row-actions-desktop" aria-label={`Actions for ${student.full_name}`}>
            {!student.archived_at && <button type="button" className="students-inline-action" disabled={!canManage} onClick={() => openStudentForm(student)}>Edit</button>}
            <button type="button" className={`students-inline-action ${student.archived_at ? "" : "is-danger"}`} disabled={!canManage || busy} onClick={() => void archiveStudent(student)}>{student.archived_at ? "Restore" : "Archive"}</button>
          </div>
          <div className="students-row-menu-wrap students-row-actions-mobile">
            <button type="button" className="students-row-menu-trigger" aria-label={`More actions for ${student.full_name}`} aria-haspopup="menu" aria-expanded={openStudentActionId === student.id} onClick={() => setOpenStudentActionId((current) => current === student.id ? null : student.id)}>⋯</button>
            {openStudentActionId === student.id && <div className="students-row-menu" role="menu">
              {!student.archived_at && <button type="button" role="menuitem" disabled={!canManage} onClick={() => { setOpenStudentActionId(null); openStudentForm(student); }}>Edit student</button>}
              <button type="button" role="menuitem" disabled={!canManage || busy} className={student.archived_at ? "" : "is-danger"} onClick={() => { setOpenStudentActionId(null); void archiveStudent(student); }}>{student.archived_at ? "Restore student" : "Archive student"}</button>
            </div>}
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="page-container students-page">
      {notice && (
        <Toast
          id={notice.id}
          message={notice.text}
          type={notice.type}
          onDismiss={() => setNotice(null)}
        />
      )}
      <header className="page-heading students-heading">
        <div>
          <p className="eyebrow">REGISTRATION</p>
          <h1>Students and Labels</h1>
          <p>
            Browse schools in the current academic year, then manage their
            sections, student records, and printable labels.
          </p>
        </div>
      </header>
      {(loading || permissionLoading) ? (
        <PageSkeleton variant="cards" label="Loading schools and student directory" />
      ) : !selectedSchoolYear ? (
        <>
          <div className="students-year-bar">
            <div className="students-current-year">
              <strong aria-live="polite">Current academic year: {loading ? "loading" : (selectedYear?.name ?? "No current academic year")}</strong>
            </div>
            <label className="students-archive-toggle">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
              />{" "}
              Show archived
            </label>
          </div>
          <div className="students-card-grid">
            {activeSchoolYears.map((row) => (
              <button
                className="students-school-card"
                key={row.id}
                onClick={() => void openSchool(row)}
              >
                <div className="students-card-icon">
                  {row.school.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="students-card-content">
                  <h2>{row.school.name}</h2>
                  <p>{graduationLabel(row.graduation_level)}</p>
                  <div className="students-card-badges">
                    <span
                      className={`students-pill gown-${row.gown_classification.toLowerCase()}`}
                    >
                      {row.gown_classification} GOWN
                    </span>
                    <span className="students-pill students-pill-color">
                      {row.gown_color ?? "BLACK"} GOWN
                    </span>
                    <span className="students-pill">
                      {sectionCounts[row.id] ?? 0} sections
                    </span>
                    <span className="students-pill">
                      {studentCounts[row.id] ?? 0} students
                    </span>
                  </div>
                </div>
                <span className="students-card-arrow">›</span>
              </button>
            ))}
            {!loading && activeSchoolYears.length === 0 && (
              <div className="students-empty">
                No schools are registered for this academic year yet. Add
                schools in Academic Years &amp; Schools first.
              </div>
            )}
          </div>
        </>
      ) : !selectedSection ? (
        <>
          <div className="students-breadcrumb">
            <button
              onClick={() => {
                setSelectedSchoolYear(null);
                setSections([]);
              }}
            >
              ← Academic year
            </button>
            <span>/</span>
            <strong>{selectedSchoolYear.school.name}</strong>
            <span className="students-context">{selectedYear?.name}</span>
          </div>
          <div className="students-school-summary">
            <div>
              <p className="eyebrow">
                {graduationLabel(selectedSchoolYear.graduation_level)}
              </p>
              <h2>{selectedSchoolYear.school.name}</h2>
              <p>
                Gown classification: <strong>{selectedSchoolYear.gown_classification}</strong>
                <span className="students-summary-divider"> · </span>
                Gown color: <strong>{selectedSchoolYear.gown_color ?? "BLACK"}</strong>
              </p>
            </div>
            <div className="students-section-actions">
              <StatusBadge status="success" children={`${visibleSections.length} sections`} />
              {canManage && <Button onClick={() => openSectionForm()}>+ Add Section</Button>}
            </div>
          </div>
          <div className="students-section-grid">
            {visibleSections.map((section) => (
              <article className="students-section-card-wrap" key={section.id}>
                <button className="students-section-card" onClick={() => void openSection(section)}>
                  <span className="students-section-symbol">▤</span>
                  <strong>{section.name}</strong>
                  <span>{sectionStudentCounts[section.id] ?? 0} students · Open student list <b>→</b></span>
                </button>
                {canManage && <div className="students-section-card-actions" aria-label={`Actions for ${section.name}`}>
                  {!section.archived_at && <button type="button" className="students-section-action" onClick={() => openSectionForm(section)}>Edit</button>}
                  <button type="button" className={`students-section-action ${section.archived_at ? "" : "is-danger"}`} onClick={() => setSectionToArchive(section)}>{section.archived_at ? "Restore" : "Archive"}</button>
                </div>}
              </article>
            ))}
            {!loading && visibleSections.length === 0 && <div className="students-empty">No sections found. Add the first section to continue.</div>}
          </div>
        </>
      ) : (
        <>
          <div className="students-breadcrumb">
            <button
              onClick={() => {
                setSelectedSection(null);
                setStudents([]);
              }}
            >
              ← {selectedSchoolYear.school.name}
            </button>
            <span>/</span>
            <strong>{selectedSection.name}</strong>
          </div>
          <section className="students-panel">
            <div className="students-panel-heading">
              <div>
                <p className="eyebrow">
                  {selectedYear?.name} ·{" "}
                  {graduationLabel(selectedSchoolYear.graduation_level)}
                </p>
                <h2>{selectedSection.name}</h2>
                <p>
                  {selectedSchoolYear.school.name} · {visibleStudents.length}{" "}
                  displayed students
                </p>
              </div>
              <div className="students-actions">
                <div className="students-label-dropdown">
                  <Button variant="outline" aria-expanded={labelsMenuOpen} onClick={() => setLabelsMenuOpen((open) => !open)}>More actions <span aria-hidden="true">▾</span></Button>
                  {labelsMenuOpen && <div className="students-label-menu" role="menu">
                    <button type="button" role="menuitem" onClick={() => { setLabelsMenuOpen(false); setImportSource("EXCEL"); setPreviewRows([]); setImportOpen(true); }}>Import Lists</button>
                    <div className="students-menu-divider" />
                    <button type="button" role="menuitem" onClick={() => { setLabelsMenuOpen(false); void downloadLabelsPdf(); }}>Download Labels (PDF)</button>
                    <button type="button" role="menuitem" onClick={() => { setLabelsMenuOpen(false); void downloadLabelsWord(); }}>Download Labels (Word)</button>
                  </div>}
                </div>
                <Button disabled={!canManage} onClick={() => { setBatchRows([{ id: Date.now(), full_name: "", gown_size: "" }]); setBatchOpen(true); }}>+ Add Student</Button>
              </div>
            </div>
            <div className="students-list-toolbar">
              <Input
                aria-label="Search students"
                placeholder="Search student name..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Input
                aria-label="Search gown size"
                placeholder="Search gown size..."
                inputMode="numeric"
                value={sizeFilter === "ALL" ? "" : sizeFilter}
                onChange={(event) => setSizeFilter(event.target.value.trim() ? event.target.value.replace(/[^0-9]/g, "") : "ALL")}
              />
              {sizeFilter !== "ALL" && <button type="button" className="students-clear-filter" onClick={() => setSizeFilter("ALL")}>Clear filter</button>}
              <label className="students-archive-toggle">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(event) => setShowArchived(event.target.checked)}
                />{" "}
                Show archived
              </label>
            </div>
            <DataTable<Student>
              rowKey={(student) => student.id}
              data={visibleStudents}
              loading={studentLoading || permissionLoading}
              serverPagination={{ page: studentPage, pageSize: studentPageSize, total: studentTotal, onPageChange: setStudentPage, onPageSizeChange: (size) => { setStudentPageSize(size); setStudentPage(1); } }}
              emptyMessage="No students registered in this section yet."
              initialPageSize={10}
              mobilePresentation="table"
              columns={studentColumns}
            />
          </section>
        </>
      )}

      <Modal open={sectionModal} title={editingSection ? "Edit section" : "Add section"} description="Manage sections for the selected school and academic year." onClose={() => setSectionModal(false)}>
        <form className="students-form" onSubmit={(event) => void saveSection(event)}>
          <FormField label="Section name" htmlFor="student-section-name"><Input id="student-section-name" value={sectionName} onChange={(event) => setSectionName(event.target.value)} placeholder="e.g. Grade 6 - St. Matthew" maxLength={120} required /></FormField>
          <div className="ui-modal__actions"><Button type="button" variant="outline" onClick={() => setSectionModal(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : editingSection ? "Save Changes" : "Add Section"}</Button></div>
        </form>
      </Modal>
      <ConfirmDialog open={Boolean(sectionToArchive)} title={sectionToArchive?.archived_at ? "Restore section?" : "Archive section?"} message={`${sectionToArchive?.archived_at ? "Restore" : "Archive"} ${sectionToArchive?.name ?? "this section"}? Student records will be preserved.`} confirmLabel={sectionToArchive?.archived_at ? "Restore" : "Archive"} variant={sectionToArchive?.archived_at ? "primary" : "danger"} loading={busy} onCancel={() => !busy && setSectionToArchive(null)} onConfirm={() => void confirmArchiveSection()} />

      <Modal
        open={studentModal}
        title={editingStudent ? "Edit student" : "Add student"}
        description="Enter the student's name and assigned gown size."
        onClose={() => setStudentModal(false)}
      >
        <form
          className="students-form"
          onSubmit={(event) => void saveStudent(event)}
        >
          <FormField label="Student full name" htmlFor="student-full-name">
            <Input
              id="student-full-name"
              value={studentName}
              onChange={(event) => setStudentName(event.target.value)}
              required
              maxLength={180}
            />
          </FormField>
          <FormField
            label="Gown size"
            htmlFor="student-gown-size"
            hint="Enter a whole-number gown size from 10 to 70."
          >
            <Input
              id="student-gown-size"
              type="number"
              min="10"
              max="70"
              step="1"
              value={gownSize}
              onChange={(event) => setGownSize(event.target.value)}
              required
            />
          </FormField>
          <div className="ui-modal__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStudentModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !canManage}>
              {busy
                ? "Saving..."
                : editingStudent
                  ? "Save Changes"
                  : "Add Student"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={batchOpen} title="Encode Students" description={`Add students to ${selectedSection?.name ?? "this section"}. Enter several records at once, then save the roster.`} onClose={() => !busy && setBatchOpen(false)} size="lg">
        <div className="students-batch-editor">
          <div className="students-batch-head"><span>#</span><span>Student full name</span><span>Gown size</span><span></span></div>
          {batchRows.map((row, index) => <div className="students-batch-row" key={row.id}>
            <span className="students-batch-number">{index + 1}</span>
            <Input aria-label={`Student ${index + 1} full name`} placeholder="Full name" value={row.full_name} onChange={(event) => setBatchRows((current) => current.map((item) => item.id === row.id ? { ...item, full_name: event.target.value } : item))} />
            <Input aria-label={`Student ${index + 1} gown size`} type="number" min="10" max="70" step="1" placeholder="10–70" value={row.gown_size} onChange={(event) => setBatchRows((current) => current.map((item) => item.id === row.id ? { ...item, gown_size: event.target.value } : item))} />
            <button type="button" className="students-row-remove" aria-label="Remove row" onClick={() => setBatchRows((current) => current.filter((item) => item.id !== row.id))}>×</button>
          </div>)}
          <div className="students-batch-footer"><Button type="button" variant="outline" onClick={() => setBatchRows((current) => [...current, { id: Date.now() + Math.random(), full_name: "", gown_size: "" }])}>+ Add Row</Button><span>{batchRows.length} rows</span></div>
          <div className="ui-modal__actions"><Button type="button" variant="outline" onClick={() => setBatchOpen(false)}>Cancel</Button><Button disabled={busy || !canManage} onClick={() => void saveBatchStudents()}>{busy ? "Saving..." : "Save student roster"}</Button></div>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        title={
          importSource === "IMAGE"
            ? "Scan student roster"
            : "Import students from Excel"
        }
        description={
          importSource === "IMAGE"
            ? "Upload a clear picture of a printed or handwritten roster. OCR extracts text for review; it does not infer unreadable sizes."
            : "Upload an .xlsx, .xls, or .csv roster with Student Name and numeric Gown Size columns."
        }
        onClose={() => {
          if (!busy) {
            setImportOpen(false);
            setPreviewRows([]);
          }
        }}
        size="lg"
      >
        <div className="students-import">
          <div className="students-import-source">
            <button
              className={importSource === "EXCEL" ? "active" : ""}
              onClick={() => {
                setImportSource("EXCEL");
                setPreviewRows([]);
              }}
            >
              Excel / CSV
            </button>
            <button
              className={importSource === "IMAGE" ? "active" : ""}
              onClick={() => {
                setImportSource("IMAGE");
                setPreviewRows([]);
              }}
            >
              Roster Image
            </button>
          </div>
          {importSource === "EXCEL" && (
            <div className="students-import-template">
              <Button type="button" variant="outline" onClick={() => void downloadTemplate()}>Download Excel Template</Button>
            </div>
          )}
          <label className="students-upload-zone">
            {busy
              ? "Processing roster..."
              : importSource === "IMAGE"
                ? "Choose roster image"
                : "Choose Excel or CSV file"}
            <input
              type="file"
              accept={importSource === "IMAGE" ? "image/*" : ".xlsx,.xls,.csv"}
              capture={importSource === "IMAGE" ? "environment" : undefined}
              onChange={(event) => void chooseImportFile(event)}
              disabled={busy}
            />
          </label>
          {importFileName && (
            <p className="students-file-name">
              Preview from: {importFileName} <span>(source is not saved)</span>
            </p>
          )}
          {previewRows.length > 0 && (
            <>
              <div className="students-import-counts">
                <span>
                  {previewRows.filter((row) => !row.errors.length).length} valid
                </span>
                <span>
                  {previewRows.filter((row) => row.errors.length).length} need
                  correction
                </span>
              </div>
              <div className="students-preview-table">
                <table>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Student Name</th>
                      <th>Gown Size</th>
                      <th>Validation</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, index) => (
                      <tr key={`${row.row_number}-${index}`}>
                        <td>{row.row_number}</td>
                        <td>
                          <input
                            value={row.full_name}
                            onChange={(event) =>
                              setPreviewRows((current) =>
                                validateRows(
                                  current.map((item, i) =>
                                    i === index
                                      ? {
                                          ...item,
                                          full_name: event.target.value,
                                          errors: [],
                                        }
                                      : item,
                                  ),
                                ),
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            value={row.gown_size}
                            onChange={(event) =>
                              setPreviewRows((current) =>
                                validateRows(
                                  current.map((item, i) =>
                                    i === index
                                      ? {
                                          ...item,
                                          gown_size: event.target.value,
                                          errors: [],
                                        }
                                      : item,
                                  ),
                                ),
                              )
                            }
                          />
                        </td>
                        <td>
                          {row.errors.length ? (
                            <span className="students-invalid">
                              {row.errors.join("; ")}
                            </span>
                          ) : (
                            <span className="students-valid">Ready</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewRows((current) =>
                                current.filter((_, i) => i !== index),
                              )
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ui-modal__actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    setPreviewRows([]);
                    setImportFileName("");
                  }}
                >
                  Discard Preview
                </Button>
                <Button
                  disabled={
                    busy ||
                    !canManage ||
                    !previewRows.some((row) => !row.errors.length)
                  }
                  onClick={() => void confirmImport()}
                >
                  {busy
                    ? "Importing..."
                    : `Import ${previewRows.filter((row) => !row.errors.length).length} Valid Students`}
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>



    </div>
  );
}
