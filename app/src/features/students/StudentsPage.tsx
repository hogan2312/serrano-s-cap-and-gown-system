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
import { MobileStudentImageCapture } from "./MobileStudentImageCapture";
import { MobileOcrReviewScreen } from "./MobileOcrReviewScreen";
import { TesseractStudentListOcrProvider } from "./tesseractOcrProvider";
import type { OcrExtractedRow } from "./ocrImport";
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
type BatchStudentRow = { id: number; full_name: string; gown_size: string };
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

type StudentsPageProps = {
  initialSchoolYearId?: string;
  initialSectionId?: string;
  embedded?: boolean;
  onBack?: () => void;
};

export default function StudentsPage({ initialSchoolYearId, initialSectionId, embedded = false, onBack }: StudentsPageProps = {}) {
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
  const [existingStudentNames, setExistingStudentNames] = useState<Set<string>>(
    new Set(),
  );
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
    [openStudentActionId, setOpenStudentActionId] = useState<string | null>(
      null,
    );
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
  const [blankLabelCount] = useState(8);
  const [embeddedTab, setEmbeddedTab] = useState<"students" | "labels" | "ocr">("students");
  const [mobileOcrStep, setMobileOcrStep] = useState<"capture" | "review" | null>(null);
  const [mobileOcrRows, setMobileOcrRows] = useState<OcrExtractedRow[]>([]);
  const [mobileOcrWarnings, setMobileOcrWarnings] = useState<string[]>([]);
  const [mobileOcrExistingStudents, setMobileOcrExistingStudents] = useState<Array<{ id: string; full_name: string }>>([]);
  const mobileOcrProvider = useMemo(() => new TesseractStudentListOcrProvider(), []);
  const notify = (text: string, type: "success" | "danger" = "success") =>
    setNotice({ id: Date.now() + Math.random(), text, type });
  const debouncedSearch = useDebouncedValue(search);
  useEffect(() => {
    setStudentPage(1);
  }, [debouncedSearch, sizeFilter, showArchived]);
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
      await queryClient.invalidateQueries({
        queryKey: queryKeys.students.directorySetup,
      });
      const [yr, sch, links, sectionRows] = await queryClient.fetchQuery({
        queryKey: queryKeys.students.directorySetup,
        staleTime: 30_000,
        queryFn: () =>
          Promise.all([
            db
              .from("academic_years")
              .select("id,name,year,is_current,archived_at")
              .order("year", { ascending: false }),
            db
              .from("schools")
              .select("id,name,address,archived_at")
              .order("name"),
            db
              .from("school_years")
              .select(
                "id,school_id,academic_year_id,gown_classification,gown_color,graduation_level,archived_at",
              )
              .order("created_at", { ascending: false }),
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
      const countResults = await Promise.all(
        activeSectionIds.map(async (sectionId) => {
          const { count, error } = await db
            .from("school_students")
            .select("id", { count: "exact", head: true })
            .eq("school_section_id", sectionId)
            .is("archived_at", null);
          if (error) throw error;
          return { sectionId, count: count ?? 0 };
        }),
      );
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
      await queryClient.invalidateQueries({
        queryKey: queryKeys.students.sections(schoolYearId),
      });
      const data = await queryClient.fetchQuery({
        queryKey: queryKeys.students.sections(schoolYearId),
        staleTime: 30_000,
        queryFn: async () => {
          const { data, error } = await db
            .from("school_sections")
            .select("id,school_year_id,name,archived_at")
            .eq("school_year_id", schoolYearId)
            .order("name");
          if (error) throw error;
          return (data ?? []) as Section[];
        },
      });
      setSections(data);
      return data;
    },
    [db, queryClient],
  );
  // When opened from the Schools workspace, hydrate the exact school/section
  // context without showing the standalone school and section directories.
  useEffect(() => {
    if (!embedded || !initialSchoolYearId || !initialSectionId || loading || !schoolYears.length) return;
    const schoolYear = schoolYears.find((row) => row.id === initialSchoolYearId);
    if (!schoolYear) return;
    let cancelled = false;
    setSelectedYearId(schoolYear.academic_year_id);
    setSelectedSchoolYear(schoolYear);
    void loadSections(schoolYear.id).then((rows) => {
      if (cancelled) return;
      const section = rows.find((row) => row.id === initialSectionId);
      if (section) setSelectedSection(section);
    }).catch((error) => {
      if (!cancelled) notify(`Unable to open section. ${messageOf(error)}`, "danger");
    });
    return () => { cancelled = true; };
  }, [embedded, initialSchoolYearId, initialSectionId, loading, schoolYears, loadSections]);

  const loadStudents = useCallback(
    async (sectionId: string, requestedPage = studentPage) => {
      setStudentLoading(true);
      try {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.students.records(sectionId),
        });
        const from = (requestedPage - 1) * studentPageSize;
        const to = from + studentPageSize - 1;
        const queryKey = [
          ...queryKeys.students.records(sectionId),
          requestedPage,
          studentPageSize,
          normalizedStudentSearch,
          sizeFilter,
          showArchived,
        ] as const;
        const result = await queryClient.fetchQuery({
          queryKey,
          staleTime: 30_000,
          queryFn: async () => {
            let query = db
              .from("school_students")
              .select(
                "id,school_section_id,full_name,gown_size,archived_at,created_at,updated_at",
                { count: "exact" },
              )
              .eq("school_section_id", sectionId)
              .order("full_name", { ascending: true })
              .range(from, to);
            if (!showArchived) query = query.is("archived_at", null);
            if (normalizedStudentSearch)
              query = query.ilike(
                "full_name",
                `%${normalizedStudentSearch.replace(/[%,]/g, "\\$&")}%`,
              );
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
    [
      db,
      queryClient,
      studentPage,
      studentPageSize,
      normalizedStudentSearch,
      sizeFilter,
      showArchived,
    ],
  );
  useEffect(() => {
    if (!selectedSection) return;
    void loadStudents(selectedSection.id, studentPage).catch((error) =>
      notify(`Unable to load students. ${messageOf(error)}`, "danger"),
    );
  }, [
    selectedSection,
    studentPage,
    studentPageSize,
    normalizedStudentSearch,
    sizeFilter,
    showArchived,
    loadStudents,
  ]);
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
        const { error } = await db
          .from("school_sections")
          .update({ name: sectionName.trim() })
          .eq("id", editingSection.id);
        if (error) throw error;
        await loadSections(selectedSchoolYear.id);
        setSectionModal(false);
        notify("Section updated.");
        return;
      }

      // Create the section and immediately continue to its student roster.
      const { data: createdSection, error } = await db
        .from("school_sections")
        .insert({
          school_year_id: selectedSchoolYear.id,
          name: sectionName.trim(),
        })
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
    } catch (error) {
      notify(`Unable to save section. ${messageOf(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }

  async function confirmArchiveSection() {
    if (!sectionToArchive || !selectedSchoolYear) return;
    setBusy(true);
    try {
      const archived = !sectionToArchive.archived_at;
      const { error } = await db
        .from("school_sections")
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq("id", sectionToArchive.id);
      if (error) throw error;
      await loadSections(selectedSchoolYear.id);
      setSectionToArchive(null);
      notify(archived ? "Section archived." : "Section restored.");
    } catch (error) {
      notify(`Unable to update section. ${messageOf(error)}`, "danger");
    } finally {
      setBusy(false);
    }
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
      Number(gownSize) < 10 ||
      Number(gownSize) > 70
    ) {
      notify(
        !studentName.trim()
          ? "Enter the student's full name."
          : "Gown size must be a whole number from 20 to 60.",
        "danger",
      );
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
        const { error } = await db.from("school_students").insert({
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

  /** Fetch the complete active roster, independent of the table's pagination and filters. */
  async function fetchAllActiveStudents(sectionId: string): Promise<Student[]> {
    const allRows: Student[] = [];
    const batchSize = 1000;

    for (let from = 0; ; from += batchSize) {
      const { data, error } = await db
        .from("school_students")
        .select(
          "id,school_section_id,full_name,gown_size,archived_at,created_at,updated_at",
        )
        .eq("school_section_id", sectionId)
        .is("archived_at", null)
        .order("full_name", { ascending: true })
        .range(from, from + batchSize - 1);

      if (error) throw error;
      const page = (data ?? []) as Student[];
      allRows.push(...page);
      if (page.length < batchSize) break;
    }

    return allRows;
  }

  /** Download a generated file and release its temporary object URL. */
  function triggerDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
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
      (data ?? []).forEach((row) =>
        names.add(String(row.full_name).trim().toLowerCase()),
      );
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
        Number(row.gown_size) < 20 ||
        Number(row.gown_size) > 60
      )
        errors.push("Gown size must be a whole number from 20 to 60");
      if (key && current.has(key))
        errors.push("Student already exists in this section");
      if (key && seen.has(key)) errors.push("Duplicate name in uploaded list");
      if (key) seen.add(key);
      return { ...row, errors: [...new Set(errors)] };
    });
  }
  function normalizeRows(
    raw: unknown[][],
    current = existingStudentNames,
  ): ImportRow[] {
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
      const currentNames = selectedSection
        ? await fetchExistingStudentNames(selectedSection.id)
        : new Set<string>();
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
        const currentNames = selectedSection
          ? await fetchExistingStudentNames(selectedSection.id)
          : new Set<string>();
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
      notify(
        `${valid.length} students imported${invalid ? `; ${invalid} invalid rows skipped` : ""}.`,
      );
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
  function labelDocument(rows: Student[], options?: { blankCount?: number }) {
    const gownColor = escapeHtml(selectedSchoolYear?.gown_color ?? "BLACK");
    const schoolName = escapeHtml(selectedSchoolYear?.school.name ?? "");
    const sectionName = escapeHtml(selectedSection?.name ?? "");
    const blankCount = options?.blankCount ?? 0;
    const isBlank = blankCount > 0;
    const entries = isBlank
      ? Array.from({ length: blankCount }, () => null)
      : rows;
    const rowCount = Math.max(1, Math.ceil(entries.length / 4));
    const tableRows = Array.from({ length: rowCount }, (_, rowIndex) => {
      const slice = entries.slice(rowIndex * 4, rowIndex * 4 + 4);
      const cells = slice
        .map((item, idxInRow) => {
          const number = rowIndex * 4 + idxInRow + 1;
          if (isBlank) {
            return `<td><article class="label label--blank">
            <div class="hdr"><span class="brand">SERRANO'S CAP &amp; GOWN</span><span class="pill">${gownColor} GOWN</span></div>
            <div class="blank-lines">
              <div>SCHOOL: <span class="line"></span></div>
              <div>SECTION: <span class="line"></span></div>
              <div class="blank-name">NAME: <span class="line line--bold"></span></div>
            </div>
            <div class="foot"><span>GOWN SIZE:</span><span class="line line--size"></span></div>
          </article></td>`;
          }
          const student = item as Student;
          return `<td><article class="label">
          <div class="hdr"><span class="brand">SERRANO'S CAP &amp; GOWN</span><span class="pill">${gownColor} GOWN</span></div>
          <div class="meta"><div class="school">${schoolName}</div><div class="section">${sectionName}</div></div>
          <div class="name"><span class="num">${number}.</span> ${escapeHtml(student.full_name)}</div>
          <div class="foot"><span>GOWN SIZE</span><strong>${escapeHtml(student.gown_size)}</strong></div>
        </article></td>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    }).join("");

    return `<!doctype html><html><head><meta charset="utf-8"><title>SCAG Labels</title><style>
      @page{size:13in 8.5in landscape;margin:.25in}
      html,body{margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff}
      table{width:100%;border-collapse:collapse;table-layout:fixed;border:1.25pt solid #000}
      td{padding:0;vertical-align:top;border:.9pt solid #000;height:1.5in}
      .label{height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;background:#fff}
      .hdr{display:flex;align-items:center;justify-content:space-between;padding:1.4mm 2.2mm;background:#efefef;border-bottom:.6pt solid #333}
      .brand{font-size:6.8pt;font-weight:800;text-transform:uppercase}
      .pill{font-size:6.4pt;font-weight:800}
      .meta{padding:1.4mm 2.4mm 1mm;border-bottom:.5pt solid #bbb}
      .school{font-size:7.2pt;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .section{font-size:6.8pt;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .name{padding:1.6mm 2.4mm;font-size:11pt;font-weight:800;line-height:1.15;overflow-wrap:anywhere}
      .foot{display:flex;align-items:center;justify-content:space-between;padding:1.3mm 2.4mm;border-top:.6pt solid #333}
      .foot span{font-size:7pt;font-weight:700;color:#333}
      .foot strong{font-size:14pt;font-weight:900}
      .blank-lines{padding:1.6mm 2.4mm;font-size:6.8pt;font-weight:700;display:flex;flex-direction:column;gap:2.2mm}
      .blank-lines .line{display:inline-block;border-bottom:.6pt solid #777;width:72%}
      .blank-lines .line--bold{border-bottom:.8pt solid #000;width:76%}
      .line--size{display:inline-block;border-bottom:.7pt solid #666;width:62%}
      </style></head><body><table>${tableRows}</table></body></html>`;
  }

  function createLabelsPdf(rows: Student[], options?: { blankCount?: number }) {
    const pageW = 936,
      pageH = 612,
      marginX = 20,
      marginY = 20;
    const cols = 4;
    const isBlank = (options?.blankCount ?? 0) > 0;
    const totalCells = isBlank ? (options?.blankCount ?? 8) : rows.length;
    const rowCount = Math.max(1, Math.ceil(totalCells / cols));
    const cellW = (pageW - marginX * 2) / cols;
    const cellH = Math.min(118.4, (pageH - marginY * 2) / rowCount);
    const esc = (v: string) =>
      v.replace(/[\\()]/g, (m) => `\\${m}`).replace(/[^\x20-\x7e]/g, " ");
    const rect = (
      x: number,
      y: number,
      w: number,
      h: number,
      fill: string,
      stroke?: string,
      lw = 0.9,
    ) =>
      `${lw} w ${fill} ${stroke ? `${stroke} ` : ""}${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${stroke ? "B" : "f"}\n`;
    const txt = (
      s: string,
      x: number,
      y: number,
      size: number,
      bold: boolean,
      color = "0 0 0 rg",
    ) =>
      `BT /${bold ? "F2" : "F1"} ${size} Tf ${color} 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${esc(s)}) Tj ET\n`;

    const objects: string[] = [];
    const add = (body: string) => {
      objects.push(body);
      return objects.length;
    };
    const catalogId = add("");
    const pagesId = add("");
    const fontRegularId = add(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    );
    const fontBoldId = add(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    );
    const gownColor = `${selectedSchoolYear?.gown_color ?? "BLACK"} GOWN`;
    const schoolName = selectedSchoolYear?.school.name ?? "";
    const sectionName = selectedSection?.name ?? "";

    let stream = rect(
      marginX,
      pageH - marginY - cellH * rowCount,
      pageW - marginX * 2,
      cellH * rowCount,
      "1 1 1 rg",
      "0 0 0 RG",
      1.25,
    );
    for (let index = 0; index < totalCells; index++) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = marginX + col * cellW;
      const y = pageH - marginY - (row + 1) * cellH;
      stream += rect(x, y, cellW, cellH, "1 1 1 rg", "0 0 0 RG", 0.9);
      stream += rect(
        x,
        y + cellH - 18,
        cellW,
        18,
        "0.94 0.94 0.94 rg",
        "0.2 0.2 0.2 RG",
        0.6,
      );
      stream += txt("SERRANO'S CAP & GOWN", x + 7, y + cellH - 12.5, 6.8, true);
      stream += txt(
        gownColor,
        x + cellW - 7 - gownColor.length * 3.8,
        y + cellH - 12.5,
        6.8,
        true,
      );
      stream += `0.2 0.2 0.2 RG 0.6 w ${x.toFixed(2)} ${(y + 22).toFixed(2)} m ${(x + cellW).toFixed(2)} ${(y + 22).toFixed(2)} l S\n`;
      if (isBlank) {
        stream += txt("SCHOOL:", x + 7, y + cellH - 29, 6.4, true);
        stream += `0.53 0.53 0.53 RG 0.5 w ${(x + 41).toFixed(2)} ${(y + cellH - 30).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + cellH - 30).toFixed(2)} l S\n`;
        stream += txt("SECTION:", x + 7, y + cellH - 43, 6.4, true);
        stream += `0.53 0.53 0.53 RG 0.5 w ${(x + 45).toFixed(2)} ${(y + cellH - 44).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + cellH - 44).toFixed(2)} l S\n`;
        stream += txt("NAME:", x + 7, y + cellH - 60, 6.4, true);
        stream += `0 0 0 RG 0.7 w ${(x + 35).toFixed(2)} ${(y + cellH - 62).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + cellH - 62).toFixed(2)} l S\n`;
        stream += txt(
          "GOWN SIZE:",
          x + 7,
          y + 7.5,
          7.0,
          true,
          "0.2 0.2 0.2 rg",
        );
        stream += `0.4 0.4 0.4 RG 0.6 w ${(x + 55).toFixed(2)} ${(y + 7).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + 7).toFixed(2)} l S\n`;
      } else {
        const student = rows[index];
        stream += txt(
          schoolName.slice(0, 38),
          x + 7,
          y + cellH - 30,
          7.0,
          true,
        );
        stream += txt(
          sectionName.slice(0, 40),
          x + 7,
          y + cellH - 40,
          6.8,
          false,
          "0.2 0.2 0.2 rg",
        );
        stream += `0.73 0.73 0.73 RG 0.5 w ${(x + 7).toFixed(2)} ${(y + cellH - 46).toFixed(2)} m ${(x + cellW - 7).toFixed(2)} ${(y + cellH - 46).toFixed(2)} l S\n`;
        stream += txt(
          `${index + 1}. ${student.full_name}`.slice(0, 28),
          x + 7,
          y + cellH - 62,
          11,
          true,
        );
        stream += txt("GOWN SIZE", x + 7, y + 7.5, 7.0, true, "0.2 0.2 0.2 rg");
        const sizeStr = String(student.gown_size);
        stream += txt(
          sizeStr,
          x + cellW - 7 - sizeStr.length * 8.2,
          y + 6,
          14,
          true,
        );
      }
    }

    const streamId = add(
      `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}endstream`,
    );
    const pageId = add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`;

    let pdf = "%PDF-1.4\n%SCAG\n";
    const offsets: number[] = [0];
    objects.forEach((object, index) => {
      offsets.push(new TextEncoder().encode(pdf).length);
      pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xrefOffset = new TextEncoder().encode(pdf).length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
      .slice(1)
      .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
      .join(
        "",
      )}trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return new Blob([pdf], { type: "application/pdf" });
  }

  function downloadBlankLabelsPdf() {
    const blob = createLabelsPdf([], {
      blankCount: Math.max(1, blankLabelCount),
    });
    triggerDownload(
      blob,
      `SCAG-Blank-Labels-${Math.max(1, blankLabelCount)}.pdf`,
    );
  }

  function downloadBlankLabelsWord() {
    const html = labelDocument([], {
      blankCount: Math.max(1, blankLabelCount),
    });
    const blob = new Blob(["\ufeff", html], { type: "application/msword" });
    triggerDownload(
      blob,
      `SCAG-Blank-Labels-${Math.max(1, blankLabelCount)}.doc`,
    );
  }

  async function downloadLabelsWord() {
    if (!selectedSection) return;
    try {
      const rows = await fetchAllActiveStudents(selectedSection.id);
      if (!rows.length) {
        notify("There are no active students to print.", "danger");
        return;
      }
      const blob = new Blob(["\ufeff", labelDocument(rows)], {
        type: "application/msword",
      });
      triggerDownload(
        blob,
        `SCAG_Student_Labels_${selectedSection.name.replace(/[^a-z0-9_-]+/gi, "_")}.doc`,
      );
    } catch (error) {
      notify(`Unable to generate labels. ${messageOf(error)}`, "danger");
    }
  }
  async function downloadLabelsPdf() {
    if (!selectedSection) return;
    try {
      const rows = await fetchAllActiveStudents(selectedSection.id);
      if (!rows.length) {
        notify("There are no active students to download.", "danger");
        return;
      }
      const blob = createLabelsPdf(rows);
      triggerDownload(
        blob,
        `SCAG_Student_Labels_${selectedSection.name.replace(/[^a-z0-9_-]+/gi, "_")}.pdf`,
      );
      notify(`PDF labels generated for ${rows.length} students.`);
    } catch (error) {
      notify(`Unable to generate PDF labels. ${messageOf(error)}`, "danger");
    }
  }

  async function saveBatchStudents() {
    if (!selectedSection) return;
    const rows = batchRows
      .map((row) => ({
        full_name: row.full_name.trim(),
        gown_size: row.gown_size.trim(),
      }))
      .filter((row) => row.full_name || row.gown_size);
    if (!rows.length) {
      notify("Add at least one student row.", "danger");
      return;
    }
    const invalid = rows.find(
      (row) =>
        !row.full_name ||
        !/^\d+$/.test(row.gown_size) ||
        Number(row.gown_size) < 20 ||
        Number(row.gown_size) > 60,
    );
    if (invalid) {
      notify(
        "Every row needs a student name and a whole-number gown size from 10 to 70.",
        "danger",
      );
      return;
    }
    const existing = await fetchExistingStudentNames(selectedSection.id);
    const seen = new Set<string>();
    for (const row of rows) {
      const key = row.full_name.toLowerCase();
      if (existing.has(key) || seen.has(key)) {
        notify(`Duplicate student name: ${row.full_name}`, "danger");
        return;
      }
      seen.add(key);
    }
    setBusy(true);
    try {
      const { error } = await db
        .from("school_students")
        .insert(
          rows.map((row) => ({
            school_section_id: selectedSection.id,
            ...row,
          })),
        );
      if (error) throw error;
      setBatchOpen(false);
      setBatchRows([
        { id: Date.now(), full_name: "", gown_size: "" },
        { id: Date.now() + 1, full_name: "", gown_size: "" },
        { id: Date.now() + 2, full_name: "", gown_size: "" },
      ]);
      await loadStudents(selectedSection.id, studentPage);
      await loadSetup();
      notify(`${rows.length} students added successfully.`);
    } catch (error) {
      notify(`Unable to add students. ${messageOf(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }

  const studentColumns = [
    {
      key: "name",
      header: "Student Name",
      render: (student: Student) => {
        const rowIndex = visibleStudents.findIndex(
          (row) => row.id === student.id,
        );
        const displayNumber = Math.max(
          1,
          (studentPage - 1) * studentPageSize + rowIndex + 1,
        );
        return (
          <strong>
            <span className="students-number">{displayNumber}.</span>{" "}
            {student.full_name}
          </strong>
        );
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
          <div
            className="students-row-actions-desktop"
            aria-label={`Actions for ${student.full_name}`}
          >
            {!student.archived_at && (
              <button
                type="button"
                className="students-inline-action"
                disabled={!canManage}
                onClick={() => openStudentForm(student)}
              >
                Edit
              </button>
            )}
            <button
              type="button"
              className={`students-inline-action ${student.archived_at ? "" : "is-danger"}`}
              disabled={!canManage || busy}
              onClick={() => void archiveStudent(student)}
            >
              {student.archived_at ? "Restore" : "Archive"}
            </button>
          </div>
          <div className="students-row-menu-wrap students-row-actions-mobile">
            <button
              type="button"
              className="students-row-menu-trigger"
              aria-label={`More actions for ${student.full_name}`}
              aria-haspopup="menu"
              aria-expanded={openStudentActionId === student.id}
              onClick={() =>
                setOpenStudentActionId((current) =>
                  current === student.id ? null : student.id,
                )
              }
            >
              ⋯
            </button>
            {openStudentActionId === student.id && (
              <div className="students-row-menu" role="menu">
                {!student.archived_at && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canManage}
                    onClick={() => {
                      setOpenStudentActionId(null);
                      openStudentForm(student);
                    }}
                  >
                    Edit student
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  disabled={!canManage || busy}
                  className={student.archived_at ? "" : "is-danger"}
                  onClick={() => {
                    setOpenStudentActionId(null);
                    void archiveStudent(student);
                  }}
                >
                  {student.archived_at ? "Restore student" : "Archive student"}
                </button>
              </div>
            )}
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
      {!embedded && <header className="page-heading students-heading">
        <div>
          <p className="eyebrow">REGISTRATION</p>
          <h1>Students and Labels</h1>
          <p>
            Browse schools in the current academic year, then manage their
            sections, student records, and printable labels.
          </p>
        </div>
      </header>}
      {loading || permissionLoading ? (
        <PageSkeleton
          variant="cards"
          label="Loading schools and student directory"
        />
      ) : embedded && initialSectionId && !selectedSection ? (
        <PageSkeleton variant="cards" label="Opening selected section" />
      ) : !selectedSchoolYear ? (
        <>
          <div className="students-year-bar">
            <div className="students-current-year">
              <strong aria-live="polite">
                Current academic year:{" "}
                {loading
                  ? "loading"
                  : (selectedYear?.name ?? "No current academic year")}
              </strong>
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
                Gown classification:{" "}
                <strong>{selectedSchoolYear.gown_classification}</strong>
                <span className="students-summary-divider"> · </span>
                Gown color:{" "}
                <strong>{selectedSchoolYear.gown_color ?? "BLACK"}</strong>
              </p>
            </div>
            <div className="students-section-actions">
              <StatusBadge
                status="success"
                children={`${visibleSections.length} sections`}
              />
              {canManage && (
                <Button onClick={() => openSectionForm()}>+ Add Section</Button>
              )}
            </div>
          </div>
          <div className="students-section-grid">
            {visibleSections.map((section) => (
              <article className="students-section-card-wrap" key={section.id}>
                <button
                  className="students-section-card"
                  onClick={() => void openSection(section)}
                >
                  <span className="students-section-symbol">▤</span>
                  <strong>{section.name}</strong>
                  <span>
                    {sectionStudentCounts[section.id] ?? 0} students · Open
                    student list <b>→</b>
                  </span>
                </button>
                {canManage && (
                  <div
                    className="students-section-card-actions"
                    aria-label={`Actions for ${section.name}`}
                  >
                    {!section.archived_at && (
                      <button
                        type="button"
                        className="students-section-action"
                        onClick={() => openSectionForm(section)}
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      className={`students-section-action ${section.archived_at ? "" : "is-danger"}`}
                      onClick={() => setSectionToArchive(section)}
                    >
                      {section.archived_at ? "Restore" : "Archive"}
                    </button>
                  </div>
                )}
              </article>
            ))}
            {!loading && visibleSections.length === 0 && (
              <div className="students-empty">
                No sections found. Add the first section to continue.
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="students-breadcrumb">
            <button
              onClick={() => {
                if (embedded && onBack) { onBack(); return; }
                setSelectedSection(null);
                setStudents([]);
              }}
            >
              ← {embedded ? "Sections" : selectedSchoolYear.school.name}
            </button>
            <span>/</span>
            <strong>{selectedSection.name}</strong>
          </div>
          {embedded && <nav className="scag-section-tool-tabs" aria-label="Section workspace tools">
            <button type="button" className={embeddedTab === "students" ? "is-active" : ""} onClick={() => setEmbeddedTab("students")}>Students</button>
            <button type="button" className={embeddedTab === "labels" ? "is-active" : ""} onClick={() => setEmbeddedTab("labels")}>Labels</button>
            <button type="button" className={embeddedTab === "ocr" ? "is-active" : ""} onClick={() => setEmbeddedTab("ocr")}>OCR</button>
          </nav>}
          {(!embedded || embeddedTab === "students") ? <section className="students-panel">
            <div className="students-panel-heading">
              <div>
                <p className="eyebrow">
                  {selectedYear?.name} ·{" "}
                  {graduationLabel(selectedSchoolYear.graduation_level)}
                </p>
                <h2>{selectedSection.name}</h2>
                <p aria-live="polite">
                  {selectedSchoolYear.school.name} · {studentTotal} matching{" "}
                  {studentTotal === 1 ? "student" : "students"}
                </p>
              </div>
              <div className="students-actions">
                <div className="students-label-dropdown">
                  <Button
                    variant="outline"
                    aria-expanded={labelsMenuOpen}
                    onClick={() => setLabelsMenuOpen((open) => !open)}
                  >
                    More actions <span aria-hidden="true">▾</span>
                  </Button>
                  {labelsMenuOpen && (
                    <div className="students-label-menu" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setLabelsMenuOpen(false);
                          setImportSource("EXCEL");
                          setPreviewRows([]);
                          setImportOpen(true);
                        }}
                      >
                        Import Lists
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setLabelsMenuOpen(false);
                            setMobileOcrRows([]);
                            setMobileOcrWarnings([]);
                            setMobileOcrStep("capture");
                          }}
                        >
                          Scan Student List (Camera / Image)
                        </button>
                      )}
                      <div className="students-menu-divider" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setLabelsMenuOpen(false);
                          void downloadLabelsPdf();
                        }}
                      >
                        Download Labels (PDF)
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setLabelsMenuOpen(false);
                          void downloadLabelsWord();
                        }}
                      >
                        Download Labels (Word)
                      </button>
                      <div className="students-menu-divider" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setLabelsMenuOpen(false);
                          downloadBlankLabelsPdf();
                        }}
                      >
                        Download Blank Labels (PDF)
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setLabelsMenuOpen(false);
                          downloadBlankLabelsWord();
                        }}
                      >
                        Download Blank Labels (Word)
                      </button>
                    </div>
                  )}
                </div>
                <Button
                  disabled={!canManage}
                  onClick={() => {
                    setBatchRows([
                      { id: Date.now(), full_name: "", gown_size: "" },
                    ]);
                    setBatchOpen(true);
                  }}
                >
                  + Add Student
                </Button>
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
                aria-label="Filter students by gown size"
                placeholder="Filter by gown size..."
                inputMode="numeric"
                value={sizeFilter === "ALL" ? "" : sizeFilter}
                onChange={(event) =>
                  setSizeFilter(
                    event.target.value.trim()
                      ? event.target.value.replace(/[^0-9]/g, "")
                      : "ALL",
                  )
                }
              />
              {sizeFilter !== "ALL" && (
                <button
                  type="button"
                  className="students-clear-filter"
                  onClick={() => setSizeFilter("ALL")}
                >
                  Clear filter
                </button>
              )}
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
              mobilePresentation="cards"
              mobileSummaryKeys={["name", "size", "actions"]}
              serverPagination={{
                page: studentPage,
                pageSize: studentPageSize,
                total: studentTotal,
                onPageChange: setStudentPage,
                onPageSizeChange: (size) => {
                  setStudentPageSize(size);
                  setStudentPage(1);
                },
              }}
              emptyMessage={
                normalizedStudentSearch || sizeFilter !== "ALL"
                  ? "No students match the current search or gown-size filter. Clear a filter or try another value."
                  : showArchived
                    ? "No students found in this section, including archived records."
                    : "No students registered in this section yet."
              }
              initialPageSize={10}
              columns={studentColumns}
            />
          </section> : embeddedTab === "labels" ? <section className="students-panel scag-section-tool-panel">
            <div><p className="eyebrow">PRINT & EXPORT</p><h2>Student Labels</h2><p>Generate labels for the active students in {selectedSection.name}.</p></div>
            <div className="scag-section-tool-actions"><Button onClick={() => void downloadLabelsPdf()}>Download Labels (PDF)</Button><Button variant="outline" onClick={() => void downloadLabelsWord()}>Download Labels (Word)</Button><Button variant="outline" onClick={downloadBlankLabelsPdf}>Blank Labels (PDF)</Button><Button variant="outline" onClick={downloadBlankLabelsWord}>Blank Labels (Word)</Button></div>
          </section> : <section className="students-panel scag-section-tool-panel">
            <div><p className="eyebrow">LIST CAPTURE</p><h2>OCR Student List</h2><p>Take a picture with your device camera or upload a student list. Review the extracted names and gown sizes before saving.</p></div>
            <div className="scag-section-tool-actions"><Button disabled={!canManage} onClick={() => { setMobileOcrRows([]); setMobileOcrWarnings([]); setMobileOcrStep("capture"); }}>Open Camera / Upload List</Button></div>
          </section>}
        </>
      )}

      <Modal
        open={sectionModal}
        title={editingSection ? "Edit section" : "Add section"}
        description="Manage sections for the selected school and academic year."
        onClose={() => setSectionModal(false)}
      >
        <form
          className="students-form"
          onSubmit={(event) => void saveSection(event)}
        >
          <FormField label="Section name" htmlFor="student-section-name">
            <Input
              id="student-section-name"
              value={sectionName}
              onChange={(event) => setSectionName(event.target.value)}
              placeholder="e.g. Grade 6 - St. Matthew"
              maxLength={120}
              required
            />
          </FormField>
          <div className="ui-modal__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSectionModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy
                ? "Saving…"
                : editingSection
                  ? "Save Changes"
                  : "Add Section"}
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(sectionToArchive)}
        title={
          sectionToArchive?.archived_at
            ? "Restore section?"
            : "Archive section?"
        }
        message={`${sectionToArchive?.archived_at ? "Restore" : "Archive"} ${sectionToArchive?.name ?? "this section"}? Student records will be preserved.`}
        confirmLabel={sectionToArchive?.archived_at ? "Restore" : "Archive"}
        variant={sectionToArchive?.archived_at ? "primary" : "danger"}
        loading={busy}
        onCancel={() => !busy && setSectionToArchive(null)}
        onConfirm={() => void confirmArchiveSection()}
      />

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

      <Modal
        open={batchOpen}
        title="Encode Students"
        description={`Add students to ${selectedSection?.name ?? "this section"}. Enter several records at once, then save the roster.`}
        onClose={() => !busy && setBatchOpen(false)}
        size="lg"
      >
        <div className="students-batch-editor">
          <div className="students-batch-head">
            <span>#</span>
            <span>Student full name</span>
            <span>Gown size</span>
            <span></span>
          </div>
          {batchRows.map((row, index) => (
            <div className="students-batch-row" key={row.id}>
              <span className="students-batch-number">{index + 1}</span>
              <Input
                aria-label={`Student ${index + 1} full name`}
                placeholder="Full name"
                value={row.full_name}
                onChange={(event) =>
                  setBatchRows((current) =>
                    current.map((item) =>
                      item.id === row.id
                        ? { ...item, full_name: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <Input
                aria-label={`Student ${index + 1} gown size`}
                type="number"
                min="10"
                max="70"
                step="1"
                placeholder="10–70"
                value={row.gown_size}
                onChange={(event) =>
                  setBatchRows((current) =>
                    current.map((item) =>
                      item.id === row.id
                        ? { ...item, gown_size: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                className="students-row-remove"
                aria-label="Remove row"
                onClick={() =>
                  setBatchRows((current) =>
                    current.filter((item) => item.id !== row.id),
                  )
                }
              >
                ×
              </button>
            </div>
          ))}
          <div className="students-batch-footer">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setBatchRows((current) => [
                  ...current,
                  {
                    id: Date.now() + Math.random(),
                    full_name: "",
                    gown_size: "",
                  },
                ])
              }
            >
              + Add Row
            </Button>
            <span>{batchRows.length} rows</span>
          </div>
          <div className="ui-modal__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBatchOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || !canManage}
              onClick={() => void saveBatchStudents()}
            >
              {busy ? "Saving..." : "Save student roster"}
            </Button>
          </div>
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
              <Button
                type="button"
                variant="outline"
                onClick={() => void downloadTemplate()}
              >
                Download Excel Template
              </Button>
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

      {mobileOcrStep === "capture" && (
        <div className="scag-mobile-ocr-workflow">
          <MobileStudentImageCapture
            provider={mobileOcrProvider}
            onCancel={() => setMobileOcrStep(null)}
            onRowsReady={async (rows, warnings) => {
              if (!selectedSection) return;
              try {
                const existing = await fetchAllActiveStudents(selectedSection.id);
                setMobileOcrExistingStudents(existing.map((student) => ({ id: student.id, full_name: student.full_name })));
                setMobileOcrRows(rows);
                setMobileOcrWarnings(warnings);
                setMobileOcrStep("review");
              } catch (error) {
                notify(`Unable to check existing students. ${messageOf(error)}`, "danger");
              }
            }}
          />
        </div>
      )}

      {mobileOcrStep === "review" && selectedSection && (
        <div className="scag-mobile-ocr-workflow">
          {mobileOcrWarnings.length > 0 && (
            <div className="scag-mobile-card" role="status">
              <strong>Image processing notes</strong>
              {mobileOcrWarnings.map((warning, index) => <p key={`${index}-${warning}`}>{warning}</p>)}
            </div>
          )}
          <MobileOcrReviewScreen
            schoolName={selectedSchoolYear?.school.name ?? "Selected school"}
            sectionName={selectedSection.name}
            initialRows={mobileOcrRows}
            existingStudents={mobileOcrExistingStudents}
            onCancel={() => setMobileOcrStep("capture")}
            onConfirmImport={async (rowsToInsert) => {
              if (!canManage) throw new Error("You do not have permission to import students.");
              // Recheck immediately before writing so records added after the review
              // opened are not silently duplicated by this import.
              const latestExisting = await fetchExistingStudentNames(selectedSection.id);
              const incomingNames = rowsToInsert.map((row) => row.studentName.trim());
              const duplicates = incomingNames.filter((name) => latestExisting.has(name.toLowerCase()));
              if (duplicates.length) {
                throw new Error(`${duplicates.length} student name(s) now exist in this section. Reopen the review and remove or correct the duplicates.`);
              }
              const { error } = await db.from("school_students").insert(
                rowsToInsert.map((row) => ({
                  school_section_id: selectedSection.id,
                  full_name: row.studentName.trim(),
                  gown_size: String(row.gownSize),
                })),
              );
              if (error) throw error;
              await loadStudents(selectedSection.id, 1);
              await loadSetup();
              setMobileOcrStep(null);
              setMobileOcrRows([]);
              setMobileOcrWarnings([]);
            }}
          />
        </div>
      )}
    </div>
  );
}
