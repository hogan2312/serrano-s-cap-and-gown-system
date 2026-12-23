import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../../components/ui/DataTable";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Toast } from "../../components/ui/Toast";
import { usePermissions } from "../../hooks/usePermissions";
import { getSupabaseClient } from "../../lib/supabase";
import { queryKeys } from "../../lib/query/queryKeys";
type AcademicYear = {
  id: string;
  year: number;
  name: string;
  is_current: boolean;
  archived_at: string | null;
};
type School = {
  id: string;
  name: string;
  address: string | null;
  contact_person: string | null;
  contact_number: string | null;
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
  rental_price: number | null;
  school: School;
};
type SchoolSection = {
  id: string;
  school_year_id: string;
  name: string;
  archived_at: string | null;
};
type ConfirmationRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  variant: "primary" | "danger";
  onConfirm: () => Promise<void> | void;
};

type SchoolForm = {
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

function errorMessage(error: unknown) {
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

export default function AcademicYearsSchoolsPage() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  const { hasPermission, loading: permissionLoading } = usePermissions();
  const canManage =
    hasPermission("operations.manage") ||
    hasPermission("system.manage_configuration");

  const [tab, setTab] = useState<"years" | "schools">("schools");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]);
  const [sections, setSections] = useState<SchoolSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    id: number;
    text: string;
    type: "success" | "danger";
  } | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationRequest | null>(
    null,
  );
  const [selectedYearId, setSelectedYearId] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [schoolSearch, setSchoolSearch] = useState("");
  const [expandedSchoolId, setExpandedSchoolId] = useState<string | null>(null);
  const [profileSchool, setProfileSchool] = useState<SchoolYear | null>(null);
  const [selectedProfileSectionId, setSelectedProfileSectionId] = useState<
    string | null
  >(null);
  const [sectionWorkspaceTab, setSectionWorkspaceTab] = useState<
    "students" | "labels" | "ocr"
  >("students");
  const [profileSections, setProfileSections] = useState<SchoolSection[]>([]);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileStudents, setProfileStudents] = useState<
    Array<{
      id: string;
      school_section_id: string;
      full_name: string;
      gown_size: string;
      archived_at: string | null;
    }>
  >([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [selectedLabelStudentIds, setSelectedLabelStudentIds] = useState<
    string[]
  >([]);

  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [yearValue, setYearValue] = useState(String(new Date().getFullYear()));
  const [copyFromYearId, setCopyFromYearId] = useState("");

  const [schoolModalOpen, setSchoolModalOpen] = useState(false);
  const [schoolForm, setSchoolForm] = useState<SchoolForm>(emptySchoolForm);
  const [editingSchoolYear, setEditingSchoolYear] = useState<SchoolYear | null>(
    null,
  );

  const [sectionsModalSchool, setSectionsModalSchool] =
    useState<SchoolYear | null>(null);
  const [sectionName, setSectionName] = useState("");
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);

  const activeYears = useMemo(
    () => years.filter((year) => !year.archived_at),
    [years],
  );
  const selectedYear = years.find((year) => year.id === selectedYearId) ?? null;
  const displayedYears = useMemo(
    () => years.filter((year) => showArchived || !year.archived_at),
    [years, showArchived],
  );
  const displayedSchoolYears = useMemo(() => {
    const query = schoolSearch.trim().toLocaleLowerCase();
    return schoolYears.filter((row) => {
      const inYear = row.academic_year_id === selectedYearId;
      const visible =
        showArchived || (!row.archived_at && !row.school.archived_at);
      const matches =
        !query ||
        [
          row.school.name,
          row.school.address,
          row.school.contact_person,
          row.school.contact_number,
        ].some((value) => value?.toLocaleLowerCase().includes(query));
      return inYear && visible && matches;
    });
  }, [schoolYears, selectedYearId, showArchived, schoolSearch]);

  const notify = (text: string, type: "success" | "danger" = "success") =>
    setNotice({ id: Date.now() + Math.random(), text, type });
  const dismissNotice = useCallback(() => setNotice(null), []);

  function confirmRequestedAction() {
    if (!confirmation || busy) return;
    const action = confirmation.onConfirm;
    setConfirmation(null);
    void action();
  }

  const loadAll = useCallback(
    async (preferredYearId?: string) => {
      setLoading(true);
      try {
        // Invalidate the shared directory query before loading the latest server state.
        await queryClient.invalidateQueries({
          queryKey: queryKeys.academicManagement.directory,
        });
        const directory = await queryClient.fetchQuery({
          queryKey: queryKeys.academicManagement.directory,
          staleTime: 30_000,
          queryFn: async () => {
            const [yearResult, schoolResult, linkResult] = await Promise.all([
              client
                .from("academic_years")
                .select("id,year,name,is_current,archived_at")
                .order("year", { ascending: false }),
              client
                .from("schools")
                .select(
                  "id,name,address,contact_person,contact_number,archived_at",
                )
                .order("name"),
              client
                .from("school_years")
                .select(
                  "id,school_id,academic_year_id,gown_classification,gown_color,graduation_level,archived_at,rental_price",
                )
                .order("created_at", { ascending: false }),
            ]);
            if (yearResult.error)
              throw new Error(
                `Academic years: ${errorMessage(yearResult.error)}`,
              );
            if (schoolResult.error)
              throw new Error(`Schools: ${errorMessage(schoolResult.error)}`);
            if (linkResult.error)
              throw new Error(
                `School-year assignments: ${errorMessage(linkResult.error)}`,
              );
            const nextYears = (yearResult.data ?? []) as AcademicYear[];
            const schools = (schoolResult.data ?? []) as School[];
            const schoolMap = new Map(
              schools.map((school) => [school.id, school]),
            );
            const links = (linkResult.data ?? []).flatMap((link) => {
              const school = schoolMap.get(link.school_id);
              return school ? [{ ...link, school }] : [];
            }) as SchoolYear[];
            return { years: nextYears, schoolYears: links };
          },
        });
        const nextYears = directory.years;
        const links = directory.schoolYears;

        setYears(nextYears);
        setSchoolYears(links);
        setSelectedYearId((previous) => {
          if (
            preferredYearId &&
            nextYears.some((year) => year.id === preferredYearId)
          )
            return preferredYearId;
          if (previous && nextYears.some((year) => year.id === previous))
            return previous;
          return (
            nextYears.find((year) => year.is_current && !year.archived_at)
              ?.id ??
            nextYears.find((year) => !year.archived_at)?.id ??
            ""
          );
        });
      } catch (error) {
        console.error("ACADEMIC YEARS / SCHOOLS LOAD ERROR:", error);
        notify(
          `Unable to load academic years and schools. ${errorMessage(error)}`,
          "danger",
        );
      } finally {
        setLoading(false);
      }
    },
    [client, queryClient],
  );

  useEffect(() => {
    void loadAll();
    void client.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: role } = await client
        .from("user_roles")
        .select("role")
        .eq("user_id", data.user.id)
        .maybeSingle();
      setIsSuperAdmin(role?.role === "super_admin");
    });
  }, [loadAll, client]);

  const loadSections = useCallback(
    async (schoolYearId: string) => {
      const rows = await queryClient.fetchQuery({
        queryKey: queryKeys.academicManagement.sections(schoolYearId),
        staleTime: 30_000,
        queryFn: async () => {
          const { data, error } = await client
            .from("school_sections")
            .select("id,school_year_id,name,archived_at")
            .eq("school_year_id", schoolYearId)
            .order("name");
          if (error) throw error;
          return (data ?? []) as SchoolSection[];
        },
      });
      setSections(rows);
    },
    [client, queryClient],
  );

  function openCreateYear() {
    const latestExistingYear = Math.max(
      0,
      ...years.map((year) => year.year || 0),
    );
    const suggestedYear = activeYears.some((year) => year.is_current)
      ? Math.max(new Date().getFullYear(), latestExistingYear + 1)
      : new Date().getFullYear();
    setYearValue(String(suggestedYear));
    const previous = [...activeYears].sort((a, b) => b.year - a.year)[0];
    setCopyFromYearId(previous?.id ?? "");
    setYearModalOpen(true);
  }

  async function createYear(yearNumber: number, sourceId: string | null) {
    setBusy(true);
    try {
      const { data, error } = await client.rpc(
        "create_academic_year_with_copy",
        {
          p_year: yearNumber,
          p_copy_from_year_id: sourceId,
        },
      );
      if (error) throw error;
      const createdId = data as string;
      setYearModalOpen(false);
      notify(
        sourceId
          ? `Academic year ${yearNumber}-${yearNumber + 1} created. Previous year's schools and sections were copied.`
          : `Academic year ${yearNumber}-${yearNumber + 1} created.`,
      );
      await loadAll(createdId);
    } catch (error) {
      console.error("CREATE ACADEMIC YEAR ERROR:", error);
      notify(
        `Unable to create academic year. ${errorMessage(error)}`,
        "danger",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitYear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const yearNumber = Number(yearValue);
    if (
      !Number.isInteger(yearNumber) ||
      yearNumber < 2000 ||
      yearNumber > 2200
    ) {
      notify("Enter a valid year between 2000 and 2200.", "danger");
      return;
    }
    if (years.some((year) => year.year === yearNumber)) {
      notify(`Year ${yearNumber} already exists.`, "danger");
      return;
    }
    await createYear(yearNumber, copyFromYearId || null);
  }

  async function createCurrentYear() {
    const currentYear = new Date().getFullYear();
    if (years.some((year) => year.is_current && !year.archived_at)) {
      notify("A current academic year already exists.", "danger");
      return;
    }
    const source = [...activeYears].sort((a, b) => b.year - a.year)[0];
    setConfirmation({
      title: "Create current academic year?",
      message: `Create ${currentYear}-${currentYear + 1}${source ? ` and copy school assignments from ${source.name}` : ""}?`,
      confirmLabel: "Create Current Year",
      variant: "primary",
      onConfirm: () => createYear(currentYear, source?.id ?? null),
    });
  }

  async function setCurrentYear(year: AcademicYear) {
    setBusy(true);
    try {
      const { error } = await client.rpc("set_current_academic_year", {
        p_year_id: year.id,
      });
      if (error) throw error;
      notify(`${year.name} is now the current academic year.`);
      await loadAll(year.id);
    } catch (error) {
      notify(`Unable to set current year. ${errorMessage(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }

  async function archiveYear(year: AcademicYear, restore = false) {
    const verb = restore ? "Restore" : "Archive";
    setConfirmation({
      title: `${verb} academic year?`,
      message: `${verb} ${year.name}?${restore ? " It will become available in the active year list." : " It will be hidden from active year selection."}`,
      confirmLabel: `${verb} Year`,
      variant: restore ? "primary" : "danger",
      onConfirm: async () => {
        setBusy(true);
        try {
          const { data: userData, error: userError } =
            await client.auth.getUser();
          if (userError) throw userError;
          const { error } = await client
            .from("academic_years")
            .update({
              archived_at: restore ? null : new Date().toISOString(),
              archived_by: restore ? null : (userData.user?.id ?? null),
              is_current: restore ? year.is_current : false,
            })
            .eq("id", year.id);
          if (error) throw error;
          notify(
            `Academic year ${year.name} ${restore ? "restored" : "archived"}.`,
          );
          await loadAll(restore ? year.id : undefined);
        } catch (error) {
          notify(
            `Unable to ${restore ? "restore" : "archive"} year. ${errorMessage(error)}`,
            "danger",
          );
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function openNewSchool() {
    if (!selectedYearId) {
      notify("Create or select a year first.", "danger");
      return;
    }
    setEditingSchoolYear(null);
    setSchoolForm(emptySchoolForm);
    // Each graduation-level entry is its own school record so its address and
    // contact details can differ even when the school name is identical.
    setSchoolModalOpen(true);
  }

  function openEditSchool(row: SchoolYear) {
    setEditingSchoolYear(row);
    setSchoolForm({
      name: row.school.name,
      address: row.school.address ?? "",
      contact_person: row.school.contact_person ?? "",
      contact_number: row.school.contact_number ?? "",
      gown_classification: row.gown_classification,
      gown_color: row.gown_color ?? "BLACK",
      graduation_level: row.graduation_level,
      rental_price: row.rental_price == null ? "" : String(row.rental_price),
    });
    setSchoolModalOpen(true);
  }

  async function saveSchool(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedYearId || !schoolForm.name.trim()) return;
    setBusy(true);
    try {
      const schoolName = schoolForm.name.trim();

      // Duplicate detection is based on school name + academic year + level.
      // Address and contact details are intentionally not shared between entries.
      const { data: sameNameSchools, error: sameNameError } = await client
        .from("schools")
        .select("id")
        .eq("name", schoolName);
      if (sameNameError) throw sameNameError;
      const sameNameIds = (sameNameSchools ?? []).map((school) => school.id);
      let rentalPriceValue: number | null =
        schoolForm.rental_price.trim() === ""
          ? null
          : Number(schoolForm.rental_price);
      if (rentalPriceValue === null && sameNameIds.length) {
        const { data: existingPrice, error: existingPriceError } = await client
          .from("school_years")
          .select("rental_price")
          .eq("academic_year_id", selectedYearId)
          .in("school_id", sameNameIds)
          .not("rental_price", "is", null)
          .limit(1)
          .maybeSingle();
        if (existingPriceError) throw existingPriceError;
        if (existingPrice?.rental_price != null)
          rentalPriceValue = Number(existingPrice.rental_price);
      }
      if (sameNameIds.length) {
        let duplicateQuery = client
          .from("school_years")
          .select("id")
          .eq("academic_year_id", selectedYearId)
          .eq("graduation_level", schoolForm.graduation_level)
          .in("school_id", sameNameIds);
        if (editingSchoolYear)
          duplicateQuery = duplicateQuery.neq("id", editingSchoolYear.id);
        const { data: duplicate, error: duplicateError } = await duplicateQuery
          .limit(1)
          .maybeSingle();
        if (duplicateError) throw duplicateError;
        if (duplicate)
          throw new Error(
            "A school with this name is already registered for that graduation level in the selected academic year.",
          );
      }

      if (editingSchoolYear) {
        const { error: schoolError } = await client
          .from("schools")
          .update({
            name: schoolName,
            address: schoolForm.address.trim() || null,
            contact_person: schoolForm.contact_person.trim() || null,
            contact_number: schoolForm.contact_number.trim() || null,
          })
          .eq("id", editingSchoolYear.school_id);
        if (schoolError) throw schoolError;
        const { error: linkError } = await client
          .from("school_years")
          .update({
            gown_classification: schoolForm.gown_classification,
            gown_color: schoolForm.gown_color,
            graduation_level: schoolForm.graduation_level,
            rental_price: rentalPriceValue,
          })
          .eq("id", editingSchoolYear.id);
        if (linkError) throw linkError;
      } else {
        // Always create a separate school record. This keeps address, contact
        // person, and contact number independent for each graduation-level entry.
        const { data: newSchool, error: schoolInsertError } = await client
          .from("schools")
          .insert({
            name: schoolName,
            address: schoolForm.address.trim() || null,
            contact_person: schoolForm.contact_person.trim() || null,
            contact_number: schoolForm.contact_number.trim() || null,
          })
          .select("id")
          .single();
        if (schoolInsertError) throw schoolInsertError;

        const { error } = await client.from("school_years").insert({
          school_id: newSchool.id,
          academic_year_id: selectedYearId,
          gown_classification: schoolForm.gown_classification,
          gown_color: schoolForm.gown_color,
          graduation_level: schoolForm.graduation_level,
          rental_price: rentalPriceValue,
        });
        if (error) throw error;
      }
      // Keep one school-wide price across all graduation-level entries with the same
      // school name in this academic year. Their gown classifications remain independent.
      const { data: matchingSchools, error: matchingSchoolsError } =
        await client.from("schools").select("id").eq("name", schoolName);
      if (matchingSchoolsError) throw matchingSchoolsError;
      const matchingSchoolIds = (matchingSchools ?? []).map((item) => item.id);
      if (matchingSchoolIds.length) {
        const { error: sharedPriceError } = await client
          .from("school_years")
          .update({
            rental_price:
              schoolForm.rental_price.trim() === ""
                ? null
                : Number(schoolForm.rental_price),
          })
          .eq("academic_year_id", selectedYearId)
          .in("school_id", matchingSchoolIds);
        if (sharedPriceError) throw sharedPriceError;
      }

      setSchoolModalOpen(false);
      notify(
        editingSchoolYear
          ? "School information updated."
          : "School added to this year.",
      );
      await loadAll();
    } catch (error) {
      console.error("SAVE SCHOOL ERROR:", error);
      notify(`Unable to save school. ${errorMessage(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }

  async function archiveSchool(row: SchoolYear, restore = false) {
    const verb = restore ? "Restore" : "Archive";

    setConfirmation({
      title: `${verb} school?`,
      message: `${verb} ${row.school.name}?`,
      confirmLabel: `${verb} School`,
      variant: restore ? "primary" : "danger",
      onConfirm: async () => {
        setBusy(true);

        try {
          const { data: userData, error: userError } =
            await client.auth.getUser();

          if (userError) throw userError;

          const { error } = await client
            .from("schools")
            .update({
              archived_at: restore ? null : new Date().toISOString(),
              archived_by: restore ? null : (userData.user?.id ?? null),
            })
            .eq("id", row.school_id);

          if (error) throw error;

          notify(
            `School ${row.school.name} ${restore ? "restored" : "archived"}.`,
          );

          await loadAll(row.academic_year_id);
        } catch (error) {
          notify(
            `Unable to ${restore ? "restore" : "archive"} school. ${errorMessage(error)}`,
            "danger",
          );
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function openSchoolProfile(row: SchoolYear) {
    setProfileSchool(row);
    setSelectedProfileSectionId(null);
    setSectionWorkspaceTab("students");
    setSelectedLabelStudentIds([]);
    setProfileLoading(true);
    setProfileError(null);
    try {
      const { data: sectionRows, error: sectionError } = await client
        .from("school_sections")
        .select("id,school_year_id,name,archived_at")
        .eq("school_year_id", row.id)
        .order("name");
      if (sectionError) throw sectionError;
      const nextSections = (sectionRows ?? []) as SchoolSection[];
      setProfileSections(nextSections);
      const sectionIds = nextSections.map((section) => section.id);
      if (!sectionIds.length) {
        setProfileStudents([]);
      } else {
        const { data: studentRows, error: studentError } = await client
          .from("school_students")
          .select("id,school_section_id,full_name,gown_size,archived_at")
          .in("school_section_id", sectionIds)
          .order("full_name");
        if (studentError) throw studentError;
        setProfileStudents((studentRows ?? []) as typeof profileStudents);
      }
    } catch (error) {
      const message = `Unable to load school profile. ${errorMessage(error)}`;
      setProfileError(message);
      notify(message, "danger");
    } finally {
      setProfileLoading(false);
    }
  }

  function printProfileLabels() {
    const rows = profileStudents.filter((student) =>
      selectedLabelStudentIds.includes(student.id),
    );
    if (!rows.length) {
      notify("Select at least one student to prepare labels.", "danger");
      return;
    }
    const popup = window.open("", "scag-school-labels", "width=900,height=700");
    if (!popup) {
      notify("Allow pop-ups to print student labels.", "danger");
      return;
    }
    const safe = (value: string) =>
      value.replace(
        /[&<>"']/g,
        (char) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[char] ?? char,
      );
    popup.document.write(
      `<!doctype html><html><head><title>SCAG Student Labels</title><style>@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif}.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8mm}.label{height:38mm;border:1px solid #999;padding:8mm;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;text-align:center}.name{font-size:16pt;font-weight:700}.meta{font-size:10pt;margin-top:5px}</style></head><body><h2>${safe(profileSchool?.school.name ?? "SCAG")}</h2><div class="grid">${rows.map((student) => `<div class="label"><div class="name">${safe(student.full_name)}</div><div class="meta">Gown size: ${safe(student.gown_size)}</div></div>`).join("")}</div><script>window.onload=()=>window.print()<\/script></body></html>`,
    );
    popup.document.close();
  }

  async function openSections(row: SchoolYear) {
    setSectionsModalSchool(row);
    setSectionName("");
    setEditingSectionId(null);
    try {
      await loadSections(row.id);
    } catch (error) {
      notify(`Unable to load sections. ${errorMessage(error)}`, "danger");
    }
  }

  async function saveSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sectionsModalSchool || !sectionName.trim()) return;
    setBusy(true);
    try {
      const result = editingSectionId
        ? await client
            .from("school_sections")
            .update({ name: sectionName.trim() })
            .eq("id", editingSectionId)
        : await client.from("school_sections").insert({
            school_year_id: sectionsModalSchool.id,
            name: sectionName.trim(),
          });
      if (result.error) throw result.error;
      setSectionName("");
      setEditingSectionId(null);
      await loadSections(sectionsModalSchool.id);
      notify(editingSectionId ? "Section updated." : "Section added.");
    } catch (error) {
      notify(`Unable to save section. ${errorMessage(error)}`, "danger");
    } finally {
      setBusy(false);
    }
  }

  async function archiveSection(section: SchoolSection, restore = false) {
    const verb = restore ? "Restore" : "Archive";
    setConfirmation({
      title: `${verb} section?`,
      message: `${verb} ${section.name}?`,
      confirmLabel: `${verb} Section`,
      variant: restore ? "primary" : "danger",
      onConfirm: async () => {
        setBusy(true);
        try {
          const { data: userData, error: userError } =
            await client.auth.getUser();
          if (userError) throw userError;
          const { error } = await client
            .from("school_sections")
            .update({
              archived_at: restore ? null : new Date().toISOString(),
              archived_by: restore ? null : (userData.user?.id ?? null),
            })
            .eq("id", section.id);
          if (error) throw error;
          setProfileSections((current) =>
            current.map((item) =>
              item.id === section.id
                ? {
                    ...item,
                    archived_at: restore ? null : new Date().toISOString(),
                  }
                : item,
            ),
          );
          if (!restore && selectedProfileSectionId === section.id)
            setSelectedProfileSectionId(null);
          if (sectionsModalSchool) await loadSections(sectionsModalSchool.id);
          notify(`Section ${restore ? "restored" : "archived"}.`);
        } catch (error) {
          notify(`Unable to update section. ${errorMessage(error)}`, "danger");
        } finally {
          setBusy(false);
        }
      },
    });
  }

  const yearColumns: DataTableColumn<AcademicYear>[] = [
    {
      key: "year",
      header: "Year",
      render: (year: AcademicYear) => (
        <strong className="schools-year-number">{year.name}</strong>
      ),
    },
    {
      key: "schools",
      header: "Schools",
      render: (year: AcademicYear) => (
        <span>
          {
            schoolYears.filter(
              (row) =>
                row.academic_year_id === year.id &&
                !row.archived_at &&
                !row.school.archived_at,
            ).length
          }
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (year: AcademicYear) =>
        year.archived_at ? (
          <StatusBadge status="inactive">Archived</StatusBadge>
        ) : year.is_current ? (
          <StatusBadge status="success">Current</StatusBadge>
        ) : (
          <StatusBadge status="info">Active</StatusBadge>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (year: AcademicYear) => (
        <div className="data-table-actions">
          {!year.archived_at && !year.is_current && (
            <Button
              variant="outline"
              disabled={!canManage || busy}
              onClick={() => void setCurrentYear(year)}
            >
              Set Current
            </Button>
          )}
          <Button
            variant={year.archived_at ? "outline" : "danger"}
            disabled={!canManage || busy}
            onClick={() => void archiveYear(year, Boolean(year.archived_at))}
          >
            {year.archived_at ? "Restore" : "Archive"}
          </Button>
        </div>
      ),
    },
  ];

  const schoolColumns: DataTableColumn<SchoolYear>[] = [
    {
      key: "school",
      header: "School",
      render: (row: SchoolYear) => (
        <div>
          <strong>{row.school.name}</strong>
          <small className="schools-table-subtext">
            {row.school.address || "No address provided"}
          </small>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (row: SchoolYear) => (
        <div>
          {row.school.contact_person || "—"}
          <small className="schools-table-subtext">
            {row.school.contact_number || "No contact number"}
          </small>
        </div>
      ),
    },
    {
      key: "graduation",
      header: "Graduation",
      render: (row: SchoolYear) => (
        <StatusBadge status="info">
          {row.graduation_level === "GRADE_6"
            ? "GRADE 6 · ELEMENTARY"
            : row.graduation_level === "GRADE_12"
              ? "GRADE 12 · SHS"
              : "KINDER"}
        </StatusBadge>
      ),
    },
    {
      key: "classification",
      header: "Gown",
      render: (row: SchoolYear) => (
        <StatusBadge
          status={
            row.gown_classification === "OLD"
              ? "warning"
              : row.gown_classification === "ANY"
                ? "success"
                : "info"
          }
        >
          {`${row.gown_classification} · ${row.gown_color ?? "BLACK"}`}
        </StatusBadge>
      ),
    },
    {
      key: "rental_price",
      header: "Rental price",
      render: (row: SchoolYear) => (
        <strong>
          {row.rental_price == null
            ? "Not set"
            : `₱${Number(row.rental_price).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
        </strong>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row: SchoolYear) =>
        row.archived_at || row.school.archived_at ? (
          <StatusBadge status="inactive">Archived</StatusBadge>
        ) : (
          <StatusBadge status="success">Active</StatusBadge>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row: SchoolYear) => (
        <div className="data-table-actions">
          <Button variant="primary" onClick={() => void openSchoolProfile(row)}>
            Profile
          </Button>
          <Button
            variant="outline"
            disabled={
              !canManage ||
              busy ||
              Boolean(row.archived_at || row.school.archived_at)
            }
            onClick={() => openEditSchool(row)}
          >
            Edit
          </Button>
          <Button
            variant={row.school.archived_at ? "outline" : "danger"}
            disabled={!canManage || busy}
            onClick={() =>
              void archiveSchool(row, Boolean(row.school.archived_at))
            }
          >
            {row.school.archived_at ? "Restore" : "Archive"}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div
      className={`page-container schools-page${profileSchool ? " has-school-workspace" : ""}`}
    >
      {notice && (
        <Toast
          id={notice.id}
          message={notice.text}
          type={notice.type}
          onDismiss={dismissNotice}
        />
      )}
      {!profileSchool && (
        <header className="page-heading schools-page-heading">
          <div>
            <p className="eyebrow">OPERATIONS SETUP</p>
            <h1>{tab === "schools" ? "School Directory" : "Academic Years"}</h1>
            <p>
              Manage academic years, school registration, and school
              classifications.
            </p>
          </div>
        </header>
      )}

      {!profileSchool && (
        <nav className="schools-tabs" aria-label="Academic setup sections">
          <button
            type="button"
            className={tab === "years" ? "is-active" : ""}
            onClick={() => setTab("years")}
          >
            Academic Years <span>{activeYears.length}</span>
          </button>
          <button
            type="button"
            className={tab === "schools" ? "is-active" : ""}
            onClick={() => setTab("schools")}
          >
            Schools{" "}
            <span>
              {
                schoolYears.filter(
                  (row) => !row.archived_at && !row.school.archived_at,
                ).length
              }
            </span>
          </button>
        </nav>
      )}

      {!profileSchool &&
        (tab === "years" ? (
          <section className="schools-panel">
            <div className="schools-panel-heading">
              <div>
                <h2>Academic years</h2>
                <p>
                  Choose a starting year. SCAG automatically pairs it with the
                  following year.
                </p>
              </div>
              <div className="schools-panel-actions">
                {tab === "years" &&
                  !activeYears.some((year) => year.is_current) && (
                    <Button
                      disabled={!canManage || busy || permissionLoading}
                      onClick={() => void createCurrentYear()}
                    >
                      + Create Current Academic Year
                    </Button>
                  )}
                {tab === "years" &&
                  activeYears.some((year) => year.is_current) &&
                  isSuperAdmin && (
                    <Button
                      disabled={busy || permissionLoading}
                      onClick={openCreateYear}
                    >
                      + Add Academic Year
                    </Button>
                  )}
                <label className="schools-archive-toggle">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(event) => setShowArchived(event.target.checked)}
                  />{" "}
                  Show archived
                </label>
              </div>
            </div>
            {selectedYear && (
              <div className="schools-current-year">
                <div>
                  <span className="eyebrow">CURRENT YEAR</span>
                  <h2>{selectedYear.name}</h2>
                  <p>
                    {
                      schoolYears.filter(
                        (row) =>
                          row.academic_year_id === selectedYear.id &&
                          !row.archived_at &&
                          !row.school.archived_at,
                      ).length
                    }{" "}
                    participating schools
                  </p>
                </div>
                <StatusBadge status="success">
                  {selectedYear.is_current ? "Current" : "Selected"}
                </StatusBadge>
              </div>
            )}
            <DataTable<AcademicYear>
              rowKey={(year) => year.id}
              data={displayedYears}
              loading={loading || permissionLoading}
              emptyMessage="No academic years yet. Create the current academic year to get started."
              initialPageSize={10}
              mobileSummaryKeys={["year", "schools", "status", "actions"]}
              columns={yearColumns}
            />
          </section>
        ) : (
          <section className="schools-panel">
            <div className="schools-panel-heading">
              <div>
                <h2>School directory</h2>
                <p>
                  Schools are reused across years and can have separate Kinder,
                  Grade 6, and Grade 12 assignments in the same year.
                </p>
              </div>
              <div className="schools-panel-actions">
                <Button
                  disabled={!canManage || busy || !selectedYearId}
                  onClick={() => void openNewSchool()}
                >
                  + Add School
                </Button>
                <label className="schools-archive-toggle">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(event) => setShowArchived(event.target.checked)}
                  />{" "}
                  Show archived
                </label>
              </div>
            </div>
            <div className="schools-year-filter">
              <label htmlFor="school-year-filter">Academic year</label>
              <Select
                id="school-year-filter"
                value={selectedYearId}
                onChange={(event) => setSelectedYearId(event.target.value)}
              >
                {activeYears.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                    {year.is_current ? " · Current" : ""}
                  </option>
                ))}
                {activeYears.length === 0 && (
                  <option value="">No active years</option>
                )}
              </Select>
              {selectedYear && (
                <span>
                  Showing schools for <strong>{selectedYear.name}</strong>
                </span>
              )}
            </div>
            <div className="scag-mobile-school-search">
              <label htmlFor="mobile-school-search">Find a school</label>
              <Input
                id="mobile-school-search"
                type="search"
                value={schoolSearch}
                onChange={(event) => setSchoolSearch(event.target.value)}
                placeholder="Search school, address, or contact"
              />
            </div>
            <div
              className="scag-mobile-school-cards"
              aria-label="School directory"
            >
              {loading ? (
                <div className="scag-mobile-school-empty" role="status">
                  Loading schools…
                </div>
              ) : displayedSchoolYears.length === 0 ? (
                <div className="scag-mobile-school-empty">
                  No matching schools found.
                </div>
              ) : (
                displayedSchoolYears.map((row) => {
                  const expanded = expandedSchoolId === row.id;
                  const archived = Boolean(
                    row.archived_at || row.school.archived_at,
                  );
                  return (
                    <article className="scag-mobile-school-card" key={row.id}>
                      <button
                        type="button"
                        className="scag-mobile-school-card__summary"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedSchoolId(expanded ? null : row.id)
                        }
                      >
                        <span className="scag-mobile-school-card__identity">
                          <span className="scag-mobile-school-card__title-row">
                            <strong>{row.school.name}</strong>
                            <StatusBadge status="info">
                              {row.graduation_level === "GRADE_6"
                                ? "Grade 6"
                                : row.graduation_level === "GRADE_12"
                                  ? "Grade 12 · SHS"
                                  : "Kinder"}
                            </StatusBadge>
                            {archived && (
                              <StatusBadge status="inactive">
                                Archived
                              </StatusBadge>
                            )}
                          </span>
                          <small>
                            {row.school.address || "No address provided"}
                          </small>
                        </span>
                        <span
                          className={`scag-mobile-school-card__chevron${expanded ? " is-open" : ""}`}
                          aria-hidden="true"
                        >
                          ⌄
                        </span>
                      </button>
                      <div
                        className={`scag-mobile-school-card__expand${expanded ? " is-open" : ""}`}
                        aria-hidden={!expanded}
                        inert={!expanded}
                      >
                        <div className="scag-mobile-school-card__expand-inner">
                          <div className="scag-mobile-school-card__details">
                            <dl>
                              <div>
                                <dt>Contact person</dt>
                                <dd>
                                  {row.school.contact_person || "Not provided"}
                                </dd>
                              </div>
                              <div>
                                <dt>Contact number</dt>
                                <dd>
                                  {row.school.contact_number || "Not provided"}
                                </dd>
                              </div>
                              <div>
                                <dt>Gown</dt>
                                <dd>
                                  {row.gown_classification} · {row.gown_color}
                                </dd>
                              </div>
                              <div>
                                <dt>Rental price</dt>
                                <dd>
                                  {row.rental_price == null
                                    ? "Not set"
                                    : `₱${Number(row.rental_price).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                </dd>
                              </div>
                            </dl>
                            <div className="scag-mobile-school-card__actions">
                              <Button
                                type="button"
                                variant="primary"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void openSchoolProfile(row);
                                }}
                              >
                                Open profile
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={busy || archived}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void openSections(row);
                                }}
                              >
                                Manage sections
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={!canManage || busy || archived}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openEditSchool(row);
                                }}
                              >
                                Edit school
                              </Button>
                              <Button
                                type="button"
                                variant={
                                  row.school.archived_at ? "outline" : "danger"
                                }
                                disabled={!canManage || busy}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void archiveSchool(
                                    row,
                                    Boolean(row.school.archived_at),
                                  );
                                }}
                              >
                                {row.school.archived_at ? "Restore" : "Archive"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
            <div className="scag-desktop-school-table">
              <DataTable<SchoolYear>
                key={`${selectedYearId}-${showArchived}`}
                rowKey={(row) => row.id}
                data={displayedSchoolYears}
                loading={loading || permissionLoading}
                emptyMessage={
                  selectedYearId
                    ? "No schools have been added for this year yet."
                    : "Create an academic year first."
                }
                initialPageSize={10}
                mobileSummaryKeys={[
                  "school",
                  "graduation",
                  "status",
                  "actions",
                ]}
                columns={schoolColumns}
              />
            </div>
          </section>
        ))}

      {profileSchool && (
        <section
          className="scag-school-workspace"
          aria-label={`${profileSchool.school.name} workspace`}
        >
          <div className="scag-school-workspace__topbar">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setProfileSchool(null);
                setSelectedProfileSectionId(null);
              }}
            >
              ← All schools
            </Button>
            <div className="scag-school-workspace__identity">
              <div className="scag-school-workspace__eyebrows">
                <span className="eyebrow">SCHOOL WORKSPACE</span>
                <span className="scag-school-workspace__year">
                  {selectedYear?.name ?? "Academic year"}
                </span>
              </div>
              <h1>{profileSchool.school.name}</h1>
              <p>{profileSchool.school.address || "No address provided"}</p>
              <div className="scag-school-workspace__meta">
                <span>
                  {profileSchool.graduation_level === "GRADE_6"
                    ? "Grade 6 · Elementary"
                    : profileSchool.graduation_level === "GRADE_12"
                      ? "Grade 12 · SHS"
                      : "Kinder"}
                </span>
                <span>
                  {profileSchool.gown_classification === "ANY"
                    ? "Any gown classification"
                    : `${profileSchool.gown_classification} gown`}
                </span>
                <span>{profileSchool.gown_color} gown</span>
              </div>
            </div>
          </div>
          {profileLoading ? (
            <div className="scag-mobile-school-empty" role="status">
              Loading school information…
            </div>
          ) : profileError ? (
            <div
              className="scag-mobile-school-empty scag-school-profile__error"
              role="alert"
            >
              {profileError}
              <Button
                type="button"
                variant="outline"
                onClick={() => void openSchoolProfile(profileSchool)}
              >
                Try again
              </Button>
            </div>
          ) : (
            <>
              {!selectedProfileSectionId ? (
                <div className="scag-school-profile__list">
                  <div className="scag-school-workspace__section-intro">
                    <div>
                      <span className="eyebrow">ORGANIZATION</span>
                      <h2>Sections</h2>
                      <p>
                        Choose a section to manage its student list, labels, and
                        imports.
                      </p>
                    </div>
                    <Button
                      type="button"
                      disabled={
                        !canManage ||
                        busy ||
                        Boolean(
                          profileSchool.archived_at ||
                          profileSchool.school.archived_at,
                        )
                      }
                      onClick={() => {
                        setEditingSectionId(null);
                        setSectionName("");
                        void openSections(profileSchool);
                      }}
                    >
                      + Add section
                    </Button>
                  </div>
                  <div className="scag-school-workspace__section-summary">
                    <strong>
                      {
                        profileSections.filter(
                          (section) => !section.archived_at,
                        ).length
                      }
                    </strong>
                    <span>Active sections</span>
                    <i aria-hidden="true" />
                    <strong>
                      {
                        profileStudents.filter(
                          (student) => !student.archived_at,
                        ).length
                      }
                    </strong>
                    <span>Registered students</span>
                  </div>
                  {profileSections.filter((section) => !section.archived_at)
                    .length ? (
                    <div className="scag-school-workspace__section-grid">
                      {profileSections
                        .filter((section) => !section.archived_at)
                        .map((section) => {
                          const count = profileStudents.filter(
                            (student) =>
                              student.school_section_id === section.id &&
                              !student.archived_at,
                          ).length;
                          return (
                            <article
                              className="scag-school-section-card-wrap"
                              key={section.id}
                            >
                              <button
                                type="button"
                                className="scag-school-section-card"
                                onClick={() => {
                                  setSelectedProfileSectionId(section.id);
                                  setSectionWorkspaceTab("students");
                                  setSelectedLabelStudentIds([]);
                                }}
                              >
                                <span
                                  className="scag-school-section-card__icon"
                                  aria-hidden="true"
                                >
                                  ▤
                                </span>
                                <span className="scag-school-section-card__content">
                                  <strong>{section.name}</strong>
                                  <small>
                                    {count}{" "}
                                    {count === 1 ? "student" : "students"}
                                  </small>
                                  <em>
                                    Open section{" "}
                                    <span aria-hidden="true">→</span>
                                  </em>
                                </span>
                              </button>
                              <div className="scag-school-section-card__actions">
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={!canManage || busy}
                                  onClick={() => {
                                    setSectionsModalSchool(profileSchool);
                                    setEditingSectionId(section.id);
                                    setSectionName(section.name);
                                  }}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={!canManage || busy}
                                  onClick={() => void archiveSection(section)}
                                >
                                  Archive
                                </Button>
                              </div>
                            </article>
                          );
                        })}
                    </div>
                  ) : (
                    <div className="scag-school-workspace__empty">
                      <span aria-hidden="true">▤</span>
                      <strong>No active sections</strong>
                      <p>
                        Add a section to start registering students and
                        preparing labels.
                      </p>
                      <Button
                        type="button"
                        disabled={
                          !canManage ||
                          busy ||
                          Boolean(
                            profileSchool.archived_at ||
                            profileSchool.school.archived_at,
                          )
                        }
                        onClick={() => void openSections(profileSchool)}
                      >
                        + Add section
                      </Button>
                    </div>
                  )}
                  {profileSections.some((section) =>
                    Boolean(section.archived_at),
                  ) && (
                    <section className="scag-school-archived-sections">
                      <h3>Archived sections</h3>
                      {profileSections
                        .filter((section) => Boolean(section.archived_at))
                        .map((section) => (
                          <div
                            className="scag-school-archived-section"
                            key={section.id}
                          >
                            <span>
                              <strong>{section.name}</strong>
                              <small>Archived</small>
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={!canManage || busy}
                              onClick={() => void archiveSection(section, true)}
                            >
                              Restore
                            </Button>
                          </div>
                        ))}
                    </section>
                  )}
                </div>
              ) : (
                <div className="scag-school-profile__list">
                  {(() => {
                    const activeSection = profileSections.find(
                      (section) => section.id === selectedProfileSectionId,
                    );
                    const sectionStudents = profileStudents.filter(
                      (student) =>
                        student.school_section_id ===
                          selectedProfileSectionId && !student.archived_at,
                    );
                    return (
                      <>
                        <div className="scag-school-section-workspace__heading">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setSelectedProfileSectionId(null)}
                          >
                            ← Sections
                          </Button>
                          <div>
                            <h2>{activeSection?.name ?? "Section"}</h2>
                            <p>
                              {sectionStudents.length} students ·{" "}
                              {profileSchool.school.name}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={!canManage || busy || !activeSection}
                            onClick={() => {
                              if (activeSection) {
                                setSectionsModalSchool(profileSchool);
                                setEditingSectionId(activeSection.id);
                                setSectionName(activeSection.name);
                              }
                            }}
                          >
                            Edit section
                          </Button>
                        </div>
                        <nav
                          className="scag-school-workspace__tabs"
                          aria-label="Section workspace"
                        >
                          {(
                            [
                              ["students", "Students"],
                              ["labels", "Labels"],
                              ["ocr", "OCR Import"],
                            ] as const
                          ).map(([item, label]) => (
                            <button
                              key={item}
                              type="button"
                              className={
                                sectionWorkspaceTab === item ? "is-active" : ""
                              }
                              onClick={() => setSectionWorkspaceTab(item)}
                            >
                              {label}
                            </button>
                          ))}
                        </nav>
                        {sectionWorkspaceTab === "students" && (
                          <>
                            <div className="scag-school-profile__list-heading">
                              <strong>
                                Students · {sectionStudents.length}
                              </strong>
                              <Button
                                type="button"
                                onClick={() => {
                                  window.location.href = `/students?schoolYearId=${encodeURIComponent(profileSchool.id)}&sectionId=${encodeURIComponent(selectedProfileSectionId)}`;
                                }}
                              >
                                Manage students
                              </Button>
                            </div>
                            {sectionStudents.length ? (
                              sectionStudents.map((student) => (
                                <div
                                  className="scag-school-profile__row"
                                  key={student.id}
                                >
                                  <strong>{student.full_name}</strong>
                                  <span>Gown size {student.gown_size}</span>
                                </div>
                              ))
                            ) : (
                              <p className="scag-mobile-school-empty">
                                No students in this section yet.
                              </p>
                            )}
                          </>
                        )}
                        {sectionWorkspaceTab === "labels" && (
                          <>
                            <div className="scag-school-profile__list-heading">
                              <div>
                                <strong>Student labels</strong>
                                <p>
                                  Select students from {activeSection?.name}.
                                </p>
                              </div>
                              <Button
                                type="button"
                                disabled={!selectedLabelStudentIds.length}
                                onClick={printProfileLabels}
                              >
                                Print selected ({selectedLabelStudentIds.length}
                                )
                              </Button>
                            </div>
                            {sectionStudents.map((student) => (
                              <label
                                className="scag-school-profile__select-row"
                                key={student.id}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedLabelStudentIds.includes(
                                    student.id,
                                  )}
                                  onChange={(event) =>
                                    setSelectedLabelStudentIds((current) =>
                                      event.target.checked
                                        ? [...current, student.id]
                                        : current.filter(
                                            (id) => id !== student.id,
                                          ),
                                    )
                                  }
                                />
                                <span>
                                  <strong>{student.full_name}</strong>
                                  <small>Gown size {student.gown_size}</small>
                                </span>
                              </label>
                            ))}
                            {!sectionStudents.length && (
                              <p className="scag-mobile-school-empty">
                                Add students to this section before generating
                                labels.
                              </p>
                            )}
                          </>
                        )}
                        {sectionWorkspaceTab === "ocr" && (
                          <div className="scag-school-workspace__ocr">
                            <h2>Import students into {activeSection?.name}</h2>
                            <p>
                              Take a picture with your phone camera or upload a
                              student list. Review extracted names before saving
                              them to this section.
                            </p>
                            <Button
                              type="button"
                              variant="primary"
                              onClick={() => {
                                window.location.href = `/students?schoolYearId=${encodeURIComponent(profileSchool.id)}&sectionId=${encodeURIComponent(selectedProfileSectionId)}&mode=ocr`;
                              }}
                            >
                              Open camera & OCR import
                            </Button>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {confirmation && (
        <ConfirmDialog
          open={Boolean(confirmation)}
          title={confirmation.title}
          message={confirmation.message}
          confirmLabel={confirmation.confirmLabel}
          variant={confirmation.variant}
          loading={busy}
          onConfirm={confirmRequestedAction}
          onCancel={() => {
            if (!busy) setConfirmation(null);
          }}
        />
      )}

      <Modal
        open={Boolean(sectionsModalSchool)}
        title="Manage sections"
        description={
          sectionsModalSchool
            ? `${sectionsModalSchool.school.name} · ${sectionsModalSchool.graduation_level === "GRADE_6" ? "Grade 6" : sectionsModalSchool.graduation_level === "GRADE_12" ? "Grade 12 · SHS" : "Kinder"}`
            : undefined
        }
        onClose={() => {
          if (!busy) setSectionsModalSchool(null);
        }}
        size="md"
      >
        {sectionsModalSchool && (
          <div className="schools-sections-manager">
            <form
              className="schools-form"
              onSubmit={(event) => void saveSection(event)}
            >
              <FormField
                label={
                  editingSectionId ? "Edit section name" : "New section name"
                }
                htmlFor="managed-section-name"
              >
                <Input
                  id="managed-section-name"
                  value={sectionName}
                  onChange={(event) => setSectionName(event.target.value)}
                  placeholder="e.g. St. Matthew"
                  required
                  maxLength={100}
                />
              </FormField>
              <div className="ui-modal__actions">
                {editingSectionId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditingSectionId(null);
                      setSectionName("");
                    }}
                  >
                    Cancel edit
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={busy || !canManage || !sectionName.trim()}
                >
                  {busy
                    ? "Saving…"
                    : editingSectionId
                      ? "Save section"
                      : "Add section"}
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      <Modal
        open={yearModalOpen}
        title="Add academic year"
        description="Choose the starting year. SCAG will automatically generate the following year."
        onClose={() => setYearModalOpen(false)}
      >
        <form
          className="schools-form"
          onSubmit={(event) => void submitYear(event)}
        >
          <FormField
            label="Starting year"
            htmlFor="academic-year-number"
            hint="Enter the first year only, e.g. 2026."
          >
            <Input
              id="academic-year-number"
              type="number"
              min="2000"
              max="2199"
              step="1"
              value={yearValue}
              onChange={(event) => setYearValue(event.target.value)}
              required
            />
          </FormField>
          <div className="schools-year-preview">
            <span className="eyebrow">ACADEMIC YEAR PREVIEW</span>
            <strong>
              {/^\d{4}$/.test(yearValue)
                ? `${yearValue}-${Number(yearValue) + 1}`
                : "Enter a valid starting year"}
            </strong>
            <small>This exact format will be saved automatically.</small>
          </div>
          <FormField
            label="Copy school setup from"
            htmlFor="copy-from-year"
            hint="Copies school assignments, gown classifications, and sections. Existing school records are reused."
          >
            <Select
              id="copy-from-year"
              value={copyFromYearId}
              onChange={(event) => setCopyFromYearId(event.target.value)}
            >
              <option value="">Start with an empty year</option>
              {activeYears.map((year) => (
                <option key={year.id} value={year.id}>
                  {year.name}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="ui-modal__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setYearModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating..." : "Create Year"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={schoolModalOpen}
        title={editingSchoolYear ? "Edit school" : "Add school"}
        description={
          editingSchoolYear
            ? "Update school information and this year's gown classification."
            : `Add a school to ${selectedYear?.name ?? "the selected year"}.`
        }
        onClose={() => setSchoolModalOpen(false)}
        size="lg"
      >
        <form
          className="schools-form"
          onSubmit={(event) => void saveSchool(event)}
        >
          <FormField label="School name" htmlFor="school-name">
            <Input
              id="school-name"
              value={schoolForm.name}
              onChange={(event) =>
                setSchoolForm((current) => ({
                  ...current,
                  name: event.target.value,
                  school_id: "",
                }))
              }
              required
              maxLength={160}
            />
          </FormField>
          <FormField label="School address" htmlFor="school-address">
            <Input
              id="school-address"
              value={schoolForm.address}
              onChange={(event) =>
                setSchoolForm((current) => ({
                  ...current,
                  address: event.target.value,
                }))
              }
              placeholder="Complete school address"
            />
          </FormField>
          <div className="schools-form-grid">
            <FormField label="Contact person" htmlFor="school-contact-person">
              <Input
                id="school-contact-person"
                value={schoolForm.contact_person}
                onChange={(event) =>
                  setSchoolForm((current) => ({
                    ...current,
                    contact_person: event.target.value,
                  }))
                }
              />
            </FormField>
            <FormField label="Contact number" htmlFor="school-contact-number">
              <Input
                id="school-contact-number"
                type="tel"
                value={schoolForm.contact_number}
                onChange={(event) =>
                  setSchoolForm((current) => ({
                    ...current,
                    contact_number: event.target.value,
                  }))
                }
              />
            </FormField>
          </div>
          <div className="schools-form-grid">
            <FormField label="Graduation level" htmlFor="graduation-level">
              <Select
                id="graduation-level"
                value={schoolForm.graduation_level}
                onChange={(event) =>
                  setSchoolForm((current) => ({
                    ...current,
                    graduation_level: event.target
                      .value as SchoolForm["graduation_level"],
                  }))
                }
              >
                <option value="KINDER">Kinder</option>
                <option value="GRADE_6">Grade 6 – Elementary</option>
                <option value="GRADE_12">Grade 12 – SHS</option>
              </Select>
            </FormField>
            <FormField
              label="Gown classification for this year"
              htmlFor="gown-classification"
            >
              <Select
                id="gown-classification"
                value={schoolForm.gown_classification}
                onChange={(event) =>
                  setSchoolForm((current) => ({
                    ...current,
                    gown_classification: event.target
                      .value as SchoolForm["gown_classification"],
                  }))
                }
              >
                <option value="OLD">Old</option>
                <option value="NEW">New</option>
                <option value="ANY">Any</option>
              </Select>
            </FormField>
            <FormField
              label="Gown color"
              htmlFor="school-gown-color"
              hint="The selected color determines which gown inventory and size series apply to this school for the academic year."
            >
              <Select
                id="school-gown-color"
                value={schoolForm.gown_color}
                onChange={(event) =>
                  setSchoolForm((current) => ({
                    ...current,
                    gown_color: event.target.value as SchoolForm["gown_color"],
                  }))
                }
              >
                <option value="BLACK">Black gown</option>
                <option value="WHITE">White gown</option>
              </Select>
            </FormField>
          </div>
          <FormField
            label="Rental price per student (₱)"
            htmlFor="school-rental-price"
            hint="One price for this school across Kinder, Grade 6, and Grade 12 for the selected academic year."
          >
            <Input
              id="school-rental-price"
              type="number"
              min="0"
              step="0.01"
              value={schoolForm.rental_price}
              onChange={(event) =>
                setSchoolForm((current) => ({
                  ...current,
                  rental_price: event.target.value,
                }))
              }
              placeholder="Enter rental price"
            />
          </FormField>
          <div className="ui-modal__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSchoolModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy
                ? "Saving..."
                : editingSchoolYear
                  ? "Save Changes"
                  : "Add School"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
