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
import { RosterCameraDialog } from "./RosterCameraDialog";
import type { AcademicYear, School, SchoolYear, Section, Student, ImportRow, BatchStudentRow, StudentsPageProps } from "./students.types";
import { messageOf, graduationLabel, escapeHtml } from "./students.utils";
import { createStudentTableColumns } from "./studentTableColumns";
import { createLabelsDocument, createLabelsPdf } from "./labelGenerators";
import { extractRosterImageRows, normalizeSpreadsheetRows, validateStudentImportRows } from "./studentImport";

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
    [cameraOpen, setCameraOpen] = useState(false),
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
      setPreviewRows(normalizeSpreadsheetRows(rows, currentNames));
      setImportFileName(file.name);
      setImportSource("EXCEL");
    } catch (error) {
      notify(`Unable to read Excel file. ${messageOf(error)}`, "danger");
    }
  }
  async function handleImage(file: File) {
    setBusy(true);
    try {
      const extractedRows = await extractRosterImageRows(file);
      const currentNames = selectedSection
        ? await fetchExistingStudentNames(selectedSection.id)
        : new Set<string>();
      setExistingStudentNames(currentNames);
      setPreviewRows(validateStudentImportRows(extractedRows, currentNames));
      setImportFileName(file.name);
      setImportSource("IMAGE");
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




  const labelContext = {
    gownColor: selectedSchoolYear?.gown_color ?? "BLACK",
    schoolName: selectedSchoolYear?.school.name ?? "",
    sectionName: selectedSection?.name ?? "",
  };

  function downloadBlankLabelsPdf() {
    const blob = createLabelsPdf([], labelContext, {
      blankCount: Math.max(1, blankLabelCount),
    });
    triggerDownload(
      blob,
      `SCAG-Blank-Labels-${Math.max(1, blankLabelCount)}.pdf`,
    );
  }

  function downloadBlankLabelsWord() {
    const html = createLabelsDocument([], labelContext, {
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
      const blob = new Blob(["\ufeff", createLabelsDocument(rows, labelContext)], {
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
      const blob = createLabelsPdf(rows, labelContext);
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

  const studentColumns = createStudentTableColumns({
    students: visibleStudents,
    page: studentPage,
    pageSize: studentPageSize,
    canManage,
    busy,
    openStudentActionId,
    onEdit: openStudentForm,
    onArchive: archiveStudent,
    onOpenActionMenu: setOpenStudentActionId,
  });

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
          <section className="students-panel">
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
          </section>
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
          {importSource === "IMAGE" ? (
            <div className="students-image-import-actions">
              <button type="button" className="students-upload-zone" onClick={() => setCameraOpen(true)} disabled={busy}>
                <span>{busy ? "Processing roster..." : "Take a photo"}</span>
              </button>
              <label className="students-upload-zone students-native-picker">
                <span>Choose from files / photos</span>
                <input className="students-native-picker__input" type="file" accept="image/*" onChange={(event) => void chooseImportFile(event)} disabled={busy} />
              </label>
            </div>
          ) : (
            <label className="students-upload-zone students-native-picker">
              <span>{busy ? "Processing roster..." : "Choose Excel or CSV file"}</span>
              <input className="students-native-picker__input" type="file" accept=".xlsx,.xls,.csv" onChange={(event) => void chooseImportFile(event)} disabled={busy} />
            </label>
          )}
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
                            aria-label={`Student name for imported row ${row.row_number}`}
                            value={row.full_name}
                            onChange={(event) =>
                              setPreviewRows((current) =>
                                validateStudentImportRows(
                                  current.map((item, i) =>
                                    i === index
                                      ? {
                                          ...item,
                                          full_name: event.target.value,
                                          errors: [],
                                        }
                                      : item,
                                  ),
                                  existingStudentNames,
                                ),
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            aria-label={`Gown size for imported row ${row.row_number}`}
                            inputMode="numeric"
                            value={row.gown_size}
                            onChange={(event) =>
                              setPreviewRows((current) =>
                                validateStudentImportRows(
                                  current.map((item, i) =>
                                    i === index
                                      ? {
                                          ...item,
                                          gown_size: event.target.value,
                                          errors: [],
                                        }
                                      : item,
                                  ),
                                  existingStudentNames,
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

      {cameraOpen && <RosterCameraDialog onClose={() => setCameraOpen(false)} onCapture={(file) => { setCameraOpen(false); void handleImage(file); }} />}


    </div>
  );
}
