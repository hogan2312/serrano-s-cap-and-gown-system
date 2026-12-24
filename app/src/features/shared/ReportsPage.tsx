import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "../../lib/supabase";
import { usePermissions } from "../../hooks/usePermissions";
import { PageSkeleton } from "../../components/ui/AsyncState";
import { Select } from "../../components/ui/Select";
import {
  csvCell,
  dateOnly,
  reportOptions,
  requiredReportPermission,
  type ReportKind,
  type ReportRow,
} from "./reports/reports.utils";
import { ReportResults } from "./reports/ReportResults";

export function ReportsPage() {
  const { hasPermission, loading: permissionLoading } = usePermissions();
  const [kind, setKind] = useState<ReportKind>("inventory");
  const requiredPermission = requiredReportPermission(kind);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [schoolOptions, setSchoolOptions] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [yearOptions, setYearOptions] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [error, setError] = useState("");

  const generate = useCallback(async () => {
    if (from && to && from > to) {
      setError("The start date must be earlier than or equal to the end date.");
      return;
    }
    setLoading(true);
    setError("");
    setGenerated(false);
    const db = getSupabaseClient();
    const applyDateRange = (query: any, column: string): any => {
      let next = query;
      if (from) next = next.gte(column, `${from}T00:00:00`);
      if (to) next = next.lte(column, `${to}T23:59:59.999`);
      return next;
    };
    try {
      let resultRows: ReportRow[] = [];
      if (kind === "inventory") {
        const { data, error: queryError } = await db
          .from("inventory_items")
          .select(
            "item_type,gown_size,gown_color,classification,total_quantity,available_quantity,rented_quantity,awaiting_inspection_quantity,needs_repair_quantity,damaged_quantity",
          )
          .is("archived_at", null)
          .order("item_type")
          .order("gown_size");
        if (queryError) throw queryError;
        resultRows = (data ?? []).map((r) => ({
          "Item type": r.item_type,
          "Gown color": r.gown_color,
          "Gown size": r.gown_size,
          Classification: r.classification,
          "Total stock": r.total_quantity,
          Available: r.available_quantity,
          Rented: r.rented_quantity,
          "Awaiting inspection": r.awaiting_inspection_quantity,
          "Needs repair": r.needs_repair_quantity,
          Damaged: r.damaged_quantity,
        }));
      } else if (kind === "rentals") {
        const [
          { data: rentalData, error: rentalError },
          { data: distributionData, error: distributionError },
          { data: returnData, error: returnError },
          { data: links, error: linkError },
          { data: schoolData, error: schoolError },
          { data: yearData, error: yearError },
        ] = await Promise.all([
          db
            .from("rentals")
            .select(
              "id,school_academic_year_id,price_per_set,student_count,total_charge,status,created_at",
            )
            .order("created_at", { ascending: false }),
          db
            .from("distributions")
            .select("id,rental_id,total_sets,distributed_at,remarks"),
          db
            .from("returns")
            .select("distribution_id,returned_sets,returned_at"),
          db
            .from("school_academic_years")
            .select("id,school_id,academic_year_id"),
          db.from("schools").select("id,name"),
          db.from("academic_years").select("id,name"),
        ]);
        if (
          rentalError ||
          distributionError ||
          returnError ||
          linkError ||
          schoolError ||
          yearError
        )
          throw (
            rentalError ??
            distributionError ??
            returnError ??
            linkError ??
            schoolError ??
            yearError
          );
        const linkMap = new Map((links ?? []).map((r) => [r.id, r]));
        const schoolMap = new Map(
          (schoolData ?? []).map((r) => [r.id, r.name]),
        );
        const yearMap = new Map((yearData ?? []).map((r) => [r.id, r.name]));
        const returnsByDistribution = new Map<string, number>();
        for (const r of returnData ?? [])
          returnsByDistribution.set(
            r.distribution_id,
            (returnsByDistribution.get(r.distribution_id) ?? 0) +
              Number(r.returned_sets),
          );
        const distributionsByRental = new Map<
          string,
          { distributed: number; returned: number }
        >();
        for (const d of distributionData ?? []) {
          const item = distributionsByRental.get(d.rental_id) ?? {
            distributed: 0,
            returned: 0,
          };
          item.distributed += Number(d.total_sets);
          item.returned += returnsByDistribution.get(d.id) ?? 0;
          distributionsByRental.set(d.rental_id, item);
        }
        resultRows = (rentalData ?? [])
          .filter((r) => {
            const d = dateOnly(r.created_at);
            const link = linkMap.get(r.school_academic_year_id);
            return (
              (!from || d >= from) &&
              (!to || d <= to) &&
              (!schoolId || link?.school_id === schoolId) &&
              (!academicYearId || link?.academic_year_id === academicYearId)
            );
          })
          .map((r) => {
            const link = linkMap.get(r.school_academic_year_id);
            const totals = distributionsByRental.get(r.id) ?? {
              distributed: 0,
              returned: 0,
            };
            return {
              School: link
                ? (schoolMap.get(link.school_id) ?? "Unknown")
                : "Unknown",
              "Academic year": link
                ? (yearMap.get(link.academic_year_id) ?? "Unknown")
                : "Unknown",
              "Student count": r.student_count,
              "Price per set": r.price_per_set,
              "Total charge": r.total_charge,
              Status: r.status,
              Distributed: totals.distributed,
              Returned: totals.returned,
              Outstanding: Math.max(0, totals.distributed - totals.returned),
              "Created at": r.created_at,
            };
          });
      } else if (kind === "students") {
        const [
          { data: studentData, error: studentError },
          { data: sections, error: sectionError },
          { data: years, error: yearError },
          { data: schools, error: schoolError },
          { data: academicYears, error: academicError },
        ] = await Promise.all([
          db
            .from("school_students")
            .select("id,school_section_id,full_name,gown_size,created_at")
            .is("archived_at", null)
            .order("full_name"),
          db
            .from("school_sections")
            .select("id,school_year_id,name")
            .is("archived_at", null),
          db
            .from("school_years")
            .select(
              "id,school_id,academic_year_id,graduation_level,gown_classification,gown_color",
            )
            .is("archived_at", null),
          db.from("schools").select("id,name"),
          db.from("academic_years").select("id,name"),
        ]);
        if (
          studentError ||
          sectionError ||
          yearError ||
          schoolError ||
          academicError
        )
          throw (
            studentError ??
            sectionError ??
            yearError ??
            schoolError ??
            academicError
          );
        const sectionMap = new Map((sections ?? []).map((r) => [r.id, r]));
        const yearMap = new Map((years ?? []).map((r) => [r.id, r]));
        const schoolMap = new Map((schools ?? []).map((r) => [r.id, r.name]));
        const academicMap = new Map(
          (academicYears ?? []).map((r) => [r.id, r.name]),
        );
        resultRows = (studentData ?? [])
          .map((student) => {
            const section = sectionMap.get(student.school_section_id);
            const year = section
              ? yearMap.get(section.school_year_id)
              : undefined;
            return {
              Student: student.full_name,
              "Gown size": student.gown_size,
              Section: section?.name ?? "Unknown",
              School: year
                ? (schoolMap.get(year.school_id) ?? "Unknown")
                : "Unknown",
              "Academic year": year
                ? (academicMap.get(year.academic_year_id) ?? "Unknown")
                : "Unknown",
              "Graduation level": year?.graduation_level ?? "",
              Classification: year?.gown_classification ?? "",
              "Gown color": year?.gown_color ?? "BLACK",
              "Registered at": student.created_at,
              _schoolId: year?.school_id ?? "",
              _academicYearId: year?.academic_year_id ?? "",
            };
          })
          .filter((row) => {
            const registered = dateOnly(String(row["Registered at"]));
            return (
              (!schoolId || row._schoolId === schoolId) &&
              (!academicYearId || row._academicYearId === academicYearId) &&
              (!from || registered >= from) &&
              (!to || registered <= to)
            );
          })
          .map(
            (row) =>
              Object.fromEntries(
                Object.entries(row).filter(
                  ([key]) => key !== "_schoolId" && key !== "_academicYearId",
                ),
              ) as ReportRow,
          );
      } else if (kind === "finance") {
        const [
          { data: yearData, error: yearError },
          { data: linkData, error: linkError },
          { data: sectionData, error: sectionError },
          { data: studentData, error: studentError },
          { data: paymentData, error: paymentError },
          { data: expenseData, error: expenseError },
          { data: schoolData, error: schoolError },
          { data: academicData, error: academicError },
        ] = await Promise.all([
          db
            .from("school_years")
            .select(
              "id,school_id,academic_year_id,rental_price,created_at,archived_at",
            )
            .is("archived_at", null)
            .order("created_at", { ascending: false }),
          db
            .from("school_academic_years")
            .select("id,school_id,academic_year_id")
            .is("archived_at", null),
          db
            .from("school_sections")
            .select("id,school_year_id")
            .is("archived_at", null),
          db
            .from("school_students")
            .select("id,school_section_id")
            .is("archived_at", null),
          db
            .from("payments")
            .select("school_academic_year_id,amount,paid_at")
            .not("school_academic_year_id", "is", null),
          from || to
            ? db
                .from("expenses")
                .select("description,amount,incurred_on,remarks")
                .gte("incurred_on", from || "0001-01-01")
                .lte("incurred_on", to || "9999-12-31")
            : db
                .from("expenses")
                .select("description,amount,incurred_on,remarks"),
          db.from("schools").select("id,name"),
          db.from("academic_years").select("id,name"),
        ]);
        const queryError =
          yearError ??
          linkError ??
          sectionError ??
          studentError ??
          paymentError ??
          expenseError ??
          schoolError ??
          academicError;
        if (queryError) throw queryError;
        const linksByPair = new Map(
          (linkData ?? []).map((r) => [
            `${r.school_id}:${r.academic_year_id}`,
            r.id,
          ]),
        );
        const schoolNames = new Map(
          (schoolData ?? []).map((r) => [r.id, r.name]),
        );
        const yearNames = new Map(
          (academicData ?? []).map((r) => [r.id, r.name]),
        );
        const sectionCounts = new Map<string, number>();
        const sectionToYear = new Map<string, string>();
        for (const section of sectionData ?? []) {
          sectionCounts.set(section.id, 0);
          sectionToYear.set(section.id, section.school_year_id);
        }
        for (const student of studentData ?? [])
          sectionCounts.set(
            student.school_section_id,
            (sectionCounts.get(student.school_section_id) ?? 0) + 1,
          );
        const countsBySchoolYear = new Map<string, number>();
        for (const [sectionId, yearId] of sectionToYear)
          countsBySchoolYear.set(
            yearId,
            (countsBySchoolYear.get(yearId) ?? 0) +
              (sectionCounts.get(sectionId) ?? 0),
          );
        const schoolTotals = new Map<
          string,
          {
            schoolId: string;
            yearId: string;
            legacyId: string;
            price: number;
            students: number;
          }
        >();
        for (const year of yearData ?? []) {
          const key = `${year.school_id}:${year.academic_year_id}`;
          const legacyId = linksByPair.get(key);
          if (!legacyId) continue;
          const current = schoolTotals.get(key) ?? {
            schoolId: year.school_id,
            yearId: year.academic_year_id,
            legacyId,
            price: 0,
            students: 0,
          };
          current.students += countsBySchoolYear.get(year.id) ?? 0;
          // Preserve FinancePage's ordering rule: the oldest positive configured price wins.
          if (Number(year.rental_price || 0) > 0)
            current.price = Number(year.rental_price);
          schoolTotals.set(key, current);
        }
        const paidBySchool = new Map<string, number>();
        for (const payment of paymentData ?? []) {
          const paidDate = dateOnly(payment.paid_at);
          if ((!from || paidDate >= from) && (!to || paidDate <= to)) {
            const id = String(payment.school_academic_year_id);
            paidBySchool.set(
              id,
              (paidBySchool.get(id) ?? 0) + Number(payment.amount),
            );
          }
        }
        const schoolRows = [...schoolTotals.values()]
          .filter((r) => {
            const pair = [...(linkData ?? [])].find(
              (link) => link.id === r.legacyId,
            );
            return (
              (!schoolId || r.schoolId === schoolId) &&
              (!academicYearId || r.yearId === academicYearId) &&
              Boolean(pair)
            );
          })
          .map((r) => {
            const expected = r.price * r.students;
            const paid = paidBySchool.get(r.legacyId) ?? 0;
            return {
              Type: "School receivable",
              Description: `${schoolNames.get(r.schoolId) ?? "School"} · ${yearNames.get(r.yearId) ?? "Academic year"}`,
              Date: "Current",
              Amount: expected,
              Balance: Math.max(0, expected - paid),
            };
          });
        const payments = (paymentData ?? [])
          .filter((r) => {
            const paidDate = dateOnly(r.paid_at);
            return (!from || paidDate >= from) && (!to || paidDate <= to);
          })
          .map((r) => ({
            Type: "Payment received",
            Description: `School payment ${String(r.school_academic_year_id).slice(0, 8)}`,
            Date: r.paid_at,
            Amount: Number(r.amount),
            Balance: null,
          }));
        const expenses = (expenseData ?? []).map((r) => ({
          Type: "Expense",
          Description: r.description,
          Date: r.incurred_on,
          Amount: -Number(r.amount),
          Balance: null,
        }));
        resultRows = [...schoolRows, ...payments, ...expenses].sort((a, b) =>
          String(b.Date).localeCompare(String(a.Date)),
        );
      } else if (kind === "events") {
        const { data, error: queryError } = await applyDateRange(
          db
            .from("calendar_events")
            .select("title,starts_at,ends_at,status,remarks"),
          "starts_at",
        ).order("starts_at");
        if (queryError) throw queryError;
        resultRows = (data ?? []).map(
          (r: {
            title: string;
            starts_at: string;
            ends_at: string;
            status: string;
            remarks: string | null;
          }) => ({
            Event: r.title,
            Starts: r.starts_at,
            Ends: r.ends_at,
            Status: r.status,
            Remarks: r.remarks,
          }),
        );
      } else {
        const { data, error: queryError } = await applyDateRange(
          db
            .from("activity_logs")
            .select("action,entity_type,entity_id,actor_id,occurred_at"),
          "occurred_at",
        )
          .order("occurred_at", { ascending: false })
          .limit(5000);
        if (queryError) throw queryError;
        resultRows = (data ?? []).map(
          (r: {
            action: string;
            entity_type: string;
            entity_id: string | null;
            actor_id: string | null;
            occurred_at: string;
          }) => ({
            Action: r.action,
            Module: r.entity_type,
            Reference: r.entity_id,
            "User ID": r.actor_id,
            "Occurred at": r.occurred_at,
          }),
        );
      }
      const nextColumns = resultRows.length ? Object.keys(resultRows[0]) : [];
      setRows(resultRows);
      setColumns(nextColumns);
      setGenerated(true);
    } catch (cause) {
      setRows([]);
      setColumns([]);
      setError(
        cause instanceof Error
          ? cause.message
          : "The report could not be generated. Check your access and connection.",
      );
    } finally {
      setLoading(false);
    }
  }, [from, to, kind, schoolId, academicYearId]);

  useEffect(() => {
    setGenerated(false);
    setRows([]);
    setSchoolId("");
    setAcademicYearId("");
  }, [kind]);
  useEffect(() => {
    if (
      !hasPermission("operations.read") ||
      (kind !== "rentals" && kind !== "students")
    )
      return;
    let cancelled = false;
    const loadFilters = async () => {
      const db = getSupabaseClient();
      const [schools, years] = await Promise.all([
        db
          .from("schools")
          .select("id,name")
          .is("archived_at", null)
          .order("name"),
        db
          .from("academic_years")
          .select("id,name")
          .order("year", { ascending: false }),
      ]);
      if (cancelled) return;
      if (!schools.error) setSchoolOptions(schools.data ?? []);
      if (!years.error) setYearOptions(years.data ?? []);
    };
    void loadFilters().catch((cause: unknown) =>
      setError(
        cause instanceof Error
          ? cause.message
          : "Report filters could not be loaded.",
      ),
    );
    return () => {
      cancelled = true;
    };
  }, [hasPermission, kind]);
  const description = useMemo(
    () => reportOptions.find((r) => r.value === kind)?.description ?? "",
    [kind],
  );
  const exportCsv = () => {
    if (!rows.length || !columns.length) return;
    const csv = [
      columns.map(csvCell).join(","),
      ...rows.map((row) =>
        columns.map((column) => csvCell(row[column])).join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `SCAG-${kind}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (permissionLoading)
    return (
      <div className="page-container reports-page">
        <PageSkeleton variant="report" label="Checking report permissions" />
      </div>
    );
  if (!hasPermission("reports.read") || !hasPermission(requiredPermission))
    return (
      <div className="page-container reports-page">
        <header className="page-heading">
          <div>
            <p className="eyebrow">Reporting</p>
            <h1>Reports</h1>
          </div>
        </header>
        <div className="dashboard-alert" role="alert">
          Your account needs both <code>reports.read</code> and{" "}
          <code>{requiredPermission}</code> to generate this report. Ask an
          administrator to grant the appropriate permissions.
        </div>
      </div>
    );

  return (
    <div className="page-container reports-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Business intelligence</p>
          <h1>Reports</h1>
          <p className="muted">
            Generate operational and financial reports from your current SCAG
            records.
          </p>
        </div>
      </header>
      <section className="panel reports-controls">
        <div className="reports-control-grid">
          <label htmlFor="reports-kind">
            Report type
            <Select
              id="reports-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as ReportKind)}
            >
              {reportOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
          <label htmlFor="reports-from-date">
            From date
            <input
              id="reports-from-date"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label htmlFor="reports-to-date">
            To date
            <input
              id="reports-to-date"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          {(kind === "rentals" || kind === "students") && (
            <>
              <label htmlFor="reports-school">
                School
                <Select
                  id="reports-school"
                  value={schoolId}
                  onChange={(event) => setSchoolId(event.target.value)}
                >
                  <option value="">All schools</option>
                  {schoolOptions.map((school) => (
                    <option key={school.id} value={school.id}>
                      {school.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label htmlFor="reports-academic-year">
                Academic year
                <Select
                  id="reports-academic-year"
                  value={academicYearId}
                  onChange={(event) => setAcademicYearId(event.target.value)}
                >
                  <option value="">All academic years</option>
                  {yearOptions.map((year) => (
                    <option key={year.id} value={year.id}>
                      {year.name}
                    </option>
                  ))}
                </Select>
              </label>
            </>
          )}
        </div>
        <p className="reports-description">{description}</p>
        <div className="reports-actions">
          <button
            className="primary-button"
            type="button"
            onClick={() => void generate()}
            disabled={loading}
          >
            {loading ? "Generating…" : "Generate report"}
          </button>
          <button
            className="secondary-button"
            type="button"
            onClick={exportCsv}
            disabled={!generated || rows.length === 0}
          >
            Export CSV
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setFrom("");
              setTo("");
              setSchoolId("");
              setAcademicYearId("");
              setRows([]);
              setGenerated(false);
              setError("");
            }}
          >
            Clear filters
          </button>
        </div>
      </section>
      {error && (
        <div className="dashboard-alert" role="alert">
          {error}
        </div>
      )}
      <ReportResults
        columns={columns}
        rows={rows}
        loading={loading}
        generated={generated}
        reportLabel={
          reportOptions.find((report) => report.value === kind)?.label ??
          "Report"
        }
      />
    </div>
  );
}
