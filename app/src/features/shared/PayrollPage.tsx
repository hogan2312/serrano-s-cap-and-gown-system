import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { AnimatedCounter } from "../../components/ui/AnimatedCounter";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { PageHead, db, money, dateText, useRows, useCurrentUser, type Row } from "./OperationsShared";

type FormKind = "employee" | "salary" | "advance" | "payment" | null;
type FormState = Record<string, string>;
type CalculatedPayrollRecord = Row & {
  advanceTotal: number;
  paymentTotal: number;
  netPayable: number;
  remaining: number;
};

type PayrollTab = "payroll" | "salary-setup" | "employees" | "advances";

function yearForPeriod(period?: Row) {
  if (!period) return "";
  if (period.name) return String(period.name);
  if (period.start_date) return String(new Date(`${period.start_date}T00:00:00`).getFullYear());
  return "";
}

export function PayrollPage({ initialTab = "payroll" }: { initialTab?: PayrollTab }) {
  const location = useLocation();
  const navigate = useNavigate();
  const userId = useCurrentUser();
  const employees = useRows("employees", "*", "created_at");
  const periods = useRows("payroll_periods", "*", "created_at");
  const academicYears = useRows("academic_years", "id,name,year,is_current,archived_at", "year");
  const records = useRows("payroll_records", "*,employees(full_name,employee_code),payroll_periods(name)", "created_at");
  const advances = useRows("salary_advances", "*", "released_at");
  const payments = useRows("payroll_payments", "*", "paid_at");
  const profiles = useRows("profiles", "id,display_name,username");
  const [formKind, setFormKind] = useState<FormKind>(null);
  const [form, setForm] = useState<FormState>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [advanceSearch, setAdvanceSearch] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeStatus, setEmployeeStatus] = useState("active");
  const [payrollSearch, setPayrollSearch] = useState("");
  const [editingEmployee, setEditingEmployee] = useState<Row | null>(null);
  const [pendingStatusEmployee, setPendingStatusEmployee] = useState<Row | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [activeTab] = useState<PayrollTab>(initialTab);
  const currentYear = new Date().getFullYear();
  const currentAcademicYear = academicYears.rows.find((year: Row) => year.is_current && !year.archived_at) || academicYears.rows.find((year: Row) => !year.archived_at);
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState("");
  const selectedAcademicYear = academicYears.rows.find((year: Row) => year.id === selectedAcademicYearId) || currentAcademicYear;
  const selectedYearNumber = Number(selectedAcademicYear?.year);
  const selectedAcademicYearLabel = Number.isFinite(selectedYearNumber) && selectedYearNumber > 1900
    ? `${selectedYearNumber}–${selectedYearNumber + 1}`
    : (selectedAcademicYear?.start_date && selectedAcademicYear?.end_date
      ? `${new Date(`${selectedAcademicYear.start_date}T00:00:00`).getFullYear()}–${new Date(`${selectedAcademicYear.end_date}T00:00:00`).getFullYear()}`
      : "Select academic year");
  const loading = employees.loading || periods.loading || academicYears.loading || records.loading || advances.loading || payments.loading || profiles.loading;
  const dataError = [employees.error, periods.error, records.error, advances.error, payments.error, profiles.error].find(Boolean) || "";
  const profileNames = useMemo(() => Object.fromEntries(profiles.rows.map((profile: Row) => [profile.id, profile.display_name?.trim() || profile.username?.trim() || "User"])), [profiles.rows]);

  const calculated = useMemo<CalculatedPayrollRecord[]>(() => records.rows.map((record: Row): CalculatedPayrollRecord => {
    const recordAdvances = advances.rows.filter((row: Row) => row.payroll_record_id === record.id).reduce((sum: number, row: Row) => sum + Number(row.amount || 0), 0);
    const recordPayments = payments.rows.filter((row: Row) => row.payroll_record_id === record.id).reduce((sum: number, row: Row) => sum + Number(row.amount || 0), 0);
    const gross = Number(record.gross_salary || 0);
    const paid = recordAdvances + recordPayments;
    return { ...record, advanceTotal: recordAdvances, paymentTotal: recordPayments, netPayable: gross, remaining: Math.max(0, gross - paid) };
  }), [records.rows, advances.rows, payments.rows]);

  const periodForSelectedAcademicYear = periods.rows.find((period: Row) => {
    const label = String(selectedAcademicYear?.name || selectedAcademicYear?.year || "");
    const periodYear = period.start_date ? String(new Date(`${period.start_date}T00:00:00`).getFullYear()) : (String(period.name || "").match(/20\d{2}/)?.[0] || "");
    return period.name === label || periodYear === String(selectedAcademicYear?.year || label);
  });
  const yearRecords = calculated.filter((record) => record.payroll_period_id === periodForSelectedAcademicYear?.id);
  const totalGross = yearRecords.reduce((sum, row) => sum + Number(row.gross_salary || 0), 0);
  const totalAdvances = yearRecords.reduce((sum, row) => sum + row.advanceTotal, 0);
  const totalPaid = yearRecords.reduce((sum, row) => sum + row.advanceTotal + row.paymentTotal, 0);
  const totalRemaining = yearRecords.reduce((sum, row) => sum + row.remaining, 0);

  function open(kind: Exclude<FormKind, null>, record?: Row) {
    setError("");
    setEditingEmployee(kind === "employee" && record ? record : null);
    const today = new Date().toISOString().slice(0, 10);
    setForm(kind === "employee" && record ? { full_name: String(record.full_name || ""), contact_number: String(record.contact_number || "") } : kind === "advance" ? { employee_id: String(record?.employee_id || ""), employee_name: String(record?.employees?.full_name || ""), payroll_period_id: String(record?.payroll_period_id || periodForSelectedAcademicYear?.id || ""), date: today, method: "Cash" } : kind === "payment" ? { payroll_record_id: String(record?.id || ""), date: today, method: "Cash" } : kind === "salary" ? { payroll_period_id: String(periodForSelectedAcademicYear?.id || ""), employee_id: String(employees.rows.find((e: Row) => e.is_active !== false)?.id || ""), gross_salary: "" } : {});
    setFormKind(kind);
  }

  // Open the existing Record Advance modal after the Salary Advances route and
  // its employee/academic-year data have loaded. Remove the one-shot query flag.
  useEffect(() => {
    const action = new URLSearchParams(location.search).get("action");
    if (initialTab !== "advances" || action !== "record-advance" || employees.loading || periods.loading || academicYears.loading) return;
    open("advance");
    navigate(location.pathname, { replace: true });
  }, [location.pathname, location.search, navigate, initialTab, employees.loading, periods.loading, academicYears.loading]);

  function setField(key: string, value: string) { setForm((current) => ({ ...current, [key]: value })); }

  async function refreshAll() { await Promise.all([employees.refresh(), periods.refresh(), academicYears.refresh(), records.refresh(), advances.refresh(), payments.refresh(), profiles.refresh()]); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const client = db();
      if (formKind === "employee") {
        if (!form.full_name?.trim()) throw new Error("Enter the employee's full name.");
        const phone = (form.contact_number || "").trim();
        if (phone && !/^\d{4}-\d{3}-\d{4}$/.test(phone)) throw new Error("Contact number must follow 0000-000-0000.");
        const employeePayload = { full_name: form.full_name.trim(), contact_number: phone || null };
        const result = editingEmployee
          ? await client.from("employees").update(employeePayload).eq("id", editingEmployee.id)
          : await client.from("employees").insert({ ...employeePayload, recorded_by: userId });
        if (result.error) throw result.error;
      } else if (formKind === "salary") {
        const amount = Number(form.gross_salary);
        if (!form.employee_id || !form.payroll_period_id) throw new Error("Select an employee and academic year.");
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid gross salary amount.");
        const { error: e } = await client.from("payroll_records").insert({ employee_id: form.employee_id, payroll_period_id: form.payroll_period_id, gross_salary: amount, remarks: form.remarks?.trim() || null, created_by: userId });
        if (e) throw e;
      } else if (formKind === "advance" || formKind === "payment") {
        const amount = Number(form.amount);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid amount.");
        if (formKind === "advance" && (!form.employee_id || !form.payroll_period_id)) throw new Error("Select an employee and academic year.");
        if (formKind === "payment" && !form.payroll_record_id) throw new Error("Select a payroll record.");
        const commonCashFields = {
          amount,
          payment_method: form.method || "Cash",
          reference_number: form.reference_number?.trim() || null,
          remarks: form.remarks?.trim() || null,
          recorded_by: userId,
        };
        if (formKind === "advance") {
          const { error: advanceError } = await client.from("salary_advances").insert({
            employee_id: form.employee_id,
            payroll_period_id: form.payroll_period_id,
            released_at: form.date,
            ...commonCashFields,
          });
          if (advanceError) throw advanceError;
        } else {
          const { error: paymentError } = await client.from("payroll_payments").insert({
            payroll_record_id: form.payroll_record_id,
            paid_at: form.date,
            ...commonCashFields,
          });
          if (paymentError) throw paymentError;
        }
      }
      setFormKind(null); setForm({}); setEditingEmployee(null); await refreshAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save payroll record.");
    } finally { setBusy(false); }
  }

  const recordOptions = calculated.filter((r) => r.remaining > 0);
  const visibleYearRecords = yearRecords.filter((record) => {
    const query = payrollSearch.trim().toLocaleLowerCase();
    return !query || String(record.employees?.full_name || "").toLocaleLowerCase().includes(query) || String(record.employees?.employee_code || "").toLocaleLowerCase().includes(query);
  });
  const visibleEmployees = employees.rows.filter((employee: Row) => {
    const query = employeeSearch.trim().toLocaleLowerCase();
    const matchesQuery = !query || String(employee.full_name || "").toLocaleLowerCase().includes(query) || String(employee.employee_code || "").toLocaleLowerCase().includes(query) || String(employee.contact_number || "").toLocaleLowerCase().includes(query);
    const matchesStatus = employeeStatus === "all" || (employeeStatus === "active" ? employee.is_active !== false : employee.is_active === false);
    return matchesQuery && matchesStatus;
  });

  async function updateEmployeeStatus() {
    if (!pendingStatusEmployee) return;
    setStatusBusy(true); setError("");
    try {
      const { error: updateError } = await db().from("employees").update({ is_active: false }).eq("id", pendingStatusEmployee.id);
      if (updateError) throw updateError;
      setPendingStatusEmployee(null); await employees.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to deactivate employee."); }
    finally { setStatusBusy(false); }
  }

  async function activateEmployee(employee: Row) {
    setError("");
    const { error: updateError } = await db().from("employees").update({ is_active: true }).eq("id", employee.id);
    if (updateError) setError(updateError.message); else await employees.refresh();
  }
  const advanceRows = advances.rows.filter((advance: Row) => {
    const employee = employees.rows.find((item: Row) => item.id === advance.employee_id) || calculated.find((item) => item.id === advance.payroll_record_id)?.employees;
    const name = String(employee?.full_name || "").toLocaleLowerCase();
    const code = String(employee?.employee_code || "").toLocaleLowerCase();
    const query = advanceSearch.trim().toLocaleLowerCase();
    return !query || name.includes(query) || code.includes(query);
  });
  const selectedRecord = calculated.find((r) => r.id === form.payroll_record_id);

  const pageHeading = activeTab === "employees"
    ? { title: "Employees", subtitle: "Maintain employee profiles and employment information. Employee records do not require SCAG login accounts." }
    : activeTab === "salary-setup"
      ? { title: "Employee Salary Setup", subtitle: `Set each employee's gross salary for ${selectedAcademicYearLabel}.` }
      : activeTab === "advances"
        ? { title: "Salary Advances", subtitle: "Record each advance when it is released. Saved advances count toward the employee's total paid seasonal salary." }
        : { title: "Payroll Settlements", subtitle: "Review advances, final payments, and remaining salary balances after graduation." };
  const pageActions = null;

  const academicYearFilter = (activeTab === "payroll" || activeTab === "salary-setup") ? <div className="payroll-academic-filter"><label htmlFor="payroll-academic-year">Academic Year<Select id="payroll-academic-year" aria-label="Filter payroll by academic year" value={selectedAcademicYear?.id || ""} onChange={(e) => setSelectedAcademicYearId(e.target.value)}>{academicYears.rows.filter((year: Row) => !year.archived_at).map((year: Row) => { const rawYear = String(year.year ?? "").trim(); const number = Number(rawYear); const yearLabel = Number.isFinite(number) && number > 1900 ? `${number}–${number + 1}` : (String(year.name || "").trim() || "Academic year"); return <option key={year.id} value={year.id}>{yearLabel}{year.is_current ? " (Current)" : ""}</option>; })}</Select></label></div> : undefined;

  return <section className="page-container ops-page payroll-page">
    <PageHead title={pageHeading.title} subtitle={pageHeading.subtitle} action={academicYearFilter || pageActions} />
    {(error || dataError) && <div className="finance-error" role="alert">{error || dataError}</div>}
    {activeTab === "payroll" && <div className="finance-summary-grid payroll-summary-grid">
      <article className="finance-summary-card"><span>Expected Payroll</span><strong><AnimatedCounter value={totalGross} prefix="₱" decimals={2} /></strong><small>Total gross salary recorded</small></article>
      <article className="finance-summary-card"><span>Advances Released</span><strong><AnimatedCounter value={totalAdvances} prefix="₱" decimals={2} /></strong><small>Automatically deducted from salary</small></article>
      <article className="finance-summary-card"><span>Total Paid</span><strong><AnimatedCounter value={totalPaid} prefix="₱" decimals={2} /></strong><small>Includes advances and final settlements</small></article>
      <article className="finance-summary-card"><span>Remaining Payable</span><strong><AnimatedCounter value={totalRemaining} prefix="₱" decimals={2} /></strong><small>Outstanding employee balances</small></article>
    </div>}

    {activeTab === "payroll" && <section className="finance-panel payroll-panel"><div className="finance-panel-heading"><div><h2>Payroll settlements</h2><p>Gross salary is settled after graduation. Advances and final payments both count toward the amount already paid.</p></div></div>
      <div className="payroll-toolbar"><Input value={payrollSearch} onChange={(event) => setPayrollSearch(event.target.value)} placeholder="Search employee name or ID…" aria-label="Search payroll by employee" /><span>{visibleYearRecords.length} of {yearRecords.length} records</span></div>
      <div className="ops-table-wrap payroll-desktop-table"><table className="ops-table"><thead><tr><th>Employee</th><th>Year</th><th>Gross Salary</th><th>Advances</th><th>Net Payable</th><th>Paid (incl. advances)</th><th>Remaining</th><th>Actions</th></tr></thead><tbody>{visibleYearRecords.map((r) => <tr key={r.id}><td><strong>{r.employees?.full_name || "Employee"}</strong><small>{r.employees?.employee_code || "—"}</small></td><td>{yearForPeriod(periods.rows.find((period: Row) => period.id === r.payroll_period_id)) || "—"}</td><td>{money(r.gross_salary)}</td><td>{money(r.advanceTotal)}</td><td>{money(r.netPayable)}</td><td>{money(r.advanceTotal + r.paymentTotal)}</td><td><strong>{money(r.remaining)}</strong></td><td><div className="payroll-row-actions"><Button variant="outline" disabled={r.remaining <= 0} onClick={() => open("advance", r)}>Record Advance</Button><Button disabled={r.remaining <= 0} onClick={() => open("payment", r)}>Settle</Button></div></td></tr>)}{!loading && !visibleYearRecords.length && <tr><td colSpan={8} className="ops-no-records">{payrollSearch ? "No matching payroll records." : `No payroll records for ${selectedAcademicYearLabel}. Add salaries using the employee table below.`}</td></tr>}</tbody></table></div>
      <div className="finance-mobile-records payroll-mobile-records">{visibleYearRecords.map((r) => <article className="finance-mobile-record" key={r.id}><div className="finance-mobile-record__top"><div><strong>{r.employees?.full_name || "Employee"}</strong><span>{r.payroll_periods?.name || "—"}</span></div><strong className="finance-mobile-amount">{money(r.remaining)}</strong></div><div className="payroll-mobile-metrics"><div><small>Gross salary</small><strong>{money(r.gross_salary)}</strong></div><div><small>Advances</small><strong>{money(r.advanceTotal)}</strong></div><div><small>Net payable</small><strong>{money(r.netPayable)}</strong></div><div><small>Paid</small><strong>{money(r.advanceTotal + r.paymentTotal)}</strong></div></div><div className="payroll-row-actions"><Button variant="outline" disabled={r.remaining <= 0} onClick={() => open("advance", r)}>Record Advance</Button><Button disabled={r.remaining <= 0} onClick={() => open("payment", r)}>Settle</Button></div></article>)}{!loading && !visibleYearRecords.length && <p className="finance-mobile-empty">{payrollSearch ? "No matching payroll records." : `No payroll records for ${selectedAcademicYearLabel}.`}</p>}</div>
    </section>}

    {activeTab === "salary-setup" && <section className="finance-panel payroll-panel"><div className="finance-panel-heading"><div><h2>Employee salary setup</h2><p>Record the gross salary payable after graduation for {selectedAcademicYearLabel}.</p></div><Button onClick={() => open("salary")} disabled={!periodForSelectedAcademicYear}>＋ Set Salary</Button></div><div className="ops-table-wrap payroll-desktop-table"><table className="ops-table"><thead><tr><th>Employee</th><th>Salary for academic year</th><th>Action</th></tr></thead><tbody>{employees.rows.filter((employee: Row) => employee.is_active !== false).map((employee: Row) => { const existing = yearRecords.find((record: Row) => record.employee_id === employee.id); return <tr key={employee.id}><td><strong>{employee.full_name}</strong><small>{employee.employee_code || "—"}</small></td><td>{existing ? money(existing.gross_salary) : <span className="ops-pill">Not set</span>}</td><td>{existing ? "Salary recorded" : <span className="ops-pill">Not set</span>}</td></tr>; })}{!employees.loading && !employees.rows.length && <tr><td colSpan={3} className="ops-no-records">No employees registered.</td></tr>}</tbody></table></div><div className="finance-mobile-records">{employees.rows.filter((employee: Row) => employee.is_active !== false).map((employee: Row) => { const existing = yearRecords.find((record: Row) => record.employee_id === employee.id); return <article className="finance-mobile-record" key={employee.id}><div className="finance-mobile-record__top"><div><strong>{employee.full_name}</strong><span>{employee.employee_code || "Employee"}</span></div><strong>{existing ? money(existing.gross_salary) : "Not set"}</strong></div>{!existing && <span className="ops-pill">Salary not set</span>}</article>; })}</div></section>}

    {activeTab === "advances" && <section className="finance-panel payroll-panel"><div className="finance-panel-heading"><div><h2>Salary advances</h2><p>Every saved advance is recorded as paid immediately and included in the employee's total paid amount.</p></div><Button onClick={() => open("advance")}>＋ Record Advance</Button></div><div className="payroll-advance-search"><Input value={advanceSearch} onChange={(event) => setAdvanceSearch(event.target.value)} placeholder="Search employee name or ID…" aria-label="Search salary advances by employee" /></div><div className="ops-table-wrap payroll-desktop-table"><table className="ops-table"><thead><tr><th>Employee</th><th>Year</th><th>Amount</th><th>Date Released</th><th>Method</th><th>Reference</th><th>Recorded By</th></tr></thead><tbody>{advanceRows.map((a: Row) => { const r = calculated.find((item) => item.id === a.payroll_record_id); const employee = employees.rows.find((item: Row) => item.id === a.employee_id) || r?.employees; const period = periods.rows.find((item: Row) => item.id === a.payroll_period_id) || r?.payroll_periods; return <tr key={a.id}><td>{employee?.full_name || "Employee"}</td><td>{period?.name || "—"}</td><td><strong>{money(a.amount)}</strong></td><td>{dateText(a.released_at)}</td><td>{a.payment_method}</td><td>{a.reference_number || "—"}</td><td>{profileNames[a.recorded_by] || "—"}</td></tr>; })}{!loading && !advanceRows.length && <tr><td colSpan={7} className="ops-no-records">{advanceSearch ? "No matching salary advances." : "No salary advances recorded."}</td></tr>}</tbody></table></div><div className="finance-mobile-records">{advanceRows.map((a: Row) => { const r = calculated.find((item) => item.id === a.payroll_record_id); const employee = employees.rows.find((item: Row) => item.id === a.employee_id) || r?.employees; const period = periods.rows.find((item: Row) => item.id === a.payroll_period_id) || r?.payroll_periods; return <article className="finance-mobile-record" key={a.id}><div className="finance-mobile-record__top"><div><strong>{employee?.full_name || "Employee"}</strong><span>{period?.name || "—"}</span></div><strong className="finance-mobile-amount">{money(a.amount)}</strong></div><div className="finance-mobile-record__meta"><span>{dateText(a.released_at)}</span><span>{a.payment_method}</span><span>Recorded by: {profileNames[a.recorded_by] || "—"}</span></div>{a.reference_number && <small>Reference: {a.reference_number}</small>}</article>; })}{!loading && !advanceRows.length && <p className="finance-mobile-empty">{advanceSearch ? "No matching salary advances." : "No salary advances recorded."}</p>}</div></section>}

    {activeTab === "employees" && <section className="finance-panel payroll-panel"><div className="finance-panel-heading"><div><h2>Employee directory</h2><p>Employee records are separate from SCAG login accounts.</p></div><Button onClick={() => open("employee")}>＋ Add Employee</Button></div><div className="payroll-toolbar payroll-toolbar--employees"><Input value={employeeSearch} onChange={(event) => setEmployeeSearch(event.target.value)} placeholder="Search name, employee ID, or contact…" aria-label="Search employees" /><Select value={employeeStatus} onChange={(event) => setEmployeeStatus(event.target.value)} aria-label="Filter employee status"><option value="active">Active employees</option><option value="inactive">Inactive employees</option><option value="all">All employees</option></Select><span>{visibleEmployees.length} of {employees.rows.length} employees</span></div><div className="ops-table-wrap payroll-desktop-table"><table className="ops-table"><thead><tr><th>Employee ID</th><th>Full Name</th><th>Contact</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visibleEmployees.map((e) => <tr key={e.id}><td>{e.employee_code || "—"}</td><td><strong>{e.full_name}</strong></td><td>{e.contact_number || "—"}</td><td><span className={`ops-pill ${e.is_active === false ? "" : "ops-pill--paid"}`}>{e.is_active === false ? "Inactive" : "Active"}</span></td><td><div className="payroll-row-actions"><Button variant="outline" onClick={() => open("employee", e)}>Edit</Button>{e.is_active === false ? <Button variant="outline" onClick={() => void activateEmployee(e)}>Activate</Button> : <Button variant="danger" onClick={() => setPendingStatusEmployee(e)}>Deactivate</Button>}</div></td></tr>)}{!loading && !visibleEmployees.length && <tr><td colSpan={5} className="ops-no-records">{employeeSearch || employeeStatus !== "active" ? "No employees match these filters." : "No employees registered."}</td></tr>}</tbody></table></div><div className="finance-mobile-records">{visibleEmployees.map((e) => <article className="finance-mobile-record" key={e.id}><div className="finance-mobile-record__top"><div><strong>{e.full_name}</strong><span>{e.employee_code || "Employee"}</span></div><span className={`ops-pill ${e.is_active === false ? "" : "ops-pill--paid"}`}>{e.is_active === false ? "Inactive" : "Active"}</span></div><div className="finance-mobile-record__meta"><span>{e.employee_code || "No employee ID"}</span><span>{e.contact_number || "No contact"}</span></div><div className="payroll-row-actions"><Button variant="outline" onClick={() => open("employee", e)}>Edit</Button>{e.is_active === false ? <Button variant="outline" onClick={() => void activateEmployee(e)}>Activate</Button> : <Button variant="danger" onClick={() => setPendingStatusEmployee(e)}>Deactivate</Button>}</div></article>)}{!loading && !visibleEmployees.length && <p className="finance-mobile-empty">No employees match these filters.</p>}</div></section>}

    <Modal
      open={Boolean(formKind)}
      title={formKind === "employee" ? (editingEmployee ? "Edit employee" : "Add employee") : formKind === "salary" ? "Set employee salary" : formKind === "advance" ? "Record salary advance" : "Record final salary payment"}
      description={formKind === "advance" ? "This advance is recorded as paid immediately. It can be entered before the final salary is set after graduation." : undefined}
      onClose={() => { if (!busy) { setFormKind(null); setEditingEmployee(null); } }}
    >
      <form className="finance-form" onSubmit={save}>
        {formKind === "employee" && <>
          <label>Full name<Input value={form.full_name || ""} onChange={(e) => setField("full_name", e.target.value)} required /></label>
          <label>Contact number<Input type="tel" inputMode="numeric" placeholder="0912-345-6789" maxLength={13} value={form.contact_number || ""} onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 11);
            const formatted = digits.length > 7 ? `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}` : digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits;
            setField("contact_number", formatted);
          }} /></label>
        </>}
        {formKind === "salary" && <>
          <label>Employee<Select value={form.employee_id || ""} onChange={(e) => setField("employee_id", e.target.value)} required>
            <option value="">Select employee</option>
            {employees.rows.filter((e: Row) => e.is_active !== false).map((e: Row) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </Select></label>
          <label>Academic year<Select value={form.payroll_period_id || ""} onChange={(e) => setField("payroll_period_id", e.target.value)} required>
            <option value="">Select academic year</option>
            {periods.rows.filter((period: Row) => period.id === periodForSelectedAcademicYear?.id).map((period: Row) => <option key={period.id} value={period.id}>{period.name}</option>)}
          </Select></label>
          <label>Gross salary (₱)<Input type="number" min="0.01" step="0.01" value={form.gross_salary || ""} onChange={(e) => setField("gross_salary", e.target.value)} required /></label>
          <label>Remarks<Input value={form.remarks || ""} onChange={(e) => setField("remarks", e.target.value)} /></label>
        </>}
        {formKind === "advance" && <>
          <label>Employee
            <Select value={form.employee_id || ""} onChange={(e) => {
              const employeeId = e.target.value;
              const match = employees.rows.find((employee: Row) => String(employee.id) === employeeId);
              setForm((current) => ({ ...current, employee_id: employeeId, employee_name: String(match?.full_name || "") }));
            }} placeholder="Select employee" searchPlaceholder="Search employee name or ID…" required>
              <option value="">Select employee</option>
              {employees.rows
                .filter((employee: Row) => employee.is_active !== false)
                .sort((a: Row, b: Row) => String(a.full_name || "").localeCompare(String(b.full_name || "")))
                .map((employee: Row) => <option key={employee.id} value={employee.id}>{employee.full_name} · {employee.employee_code || "No ID"}</option>)}
            </Select>
          </label>
          <label>Academic year<Select value={form.payroll_period_id || ""} onChange={(e) => setField("payroll_period_id", e.target.value)} required>
            <option value="">Select academic year</option>
            {periods.rows.map((period: Row) => <option key={period.id} value={period.id}>{period.name}</option>)}
          </Select></label>
          <p className="payroll-form-note">Advances can be recorded before the final gross salary is entered after graduation. The total will be validated when salary is set.</p>
        </>}
        {formKind === "payment" && <>
          <label>Employee and academic year<Select value={form.payroll_record_id || ""} onChange={(e) => setField("payroll_record_id", e.target.value)} required>
            <option value="">Select payroll record</option>
            {recordOptions.map((record) => <option key={record.id} value={record.id}>{record.employees?.full_name} · {record.payroll_periods?.name} · Remaining {money(record.remaining)}</option>)}
          </Select></label>
          {selectedRecord && <div className="payroll-balance-hint"><span>Remaining before this transaction</span><strong>{money(selectedRecord.remaining)}</strong></div>}
        </>}
        {(formKind === "advance" || formKind === "payment") && <>
          <label>Amount (₱)<Input type="number" min="0.01" step="0.01" max={formKind === "payment" ? selectedRecord?.remaining : undefined} value={form.amount || ""} onChange={(e) => setField("amount", e.target.value)} required /></label>
          <label>{formKind === "advance" ? "Date released" : "Payment date"}<Input type="date" value={form.date || ""} onChange={(e) => setField("date", e.target.value)} required /></label>
          <label>Payment method<Select value={form.method || "Cash"} onChange={(e) => setField("method", e.target.value)}><option>Cash</option><option>GCash</option><option>Bank Transfer</option><option>Other</option></Select></label>
          <label>Reference number (optional)<Input value={form.reference_number || ""} onChange={(e) => setField("reference_number", e.target.value)} /></label>
          <label>Remarks (optional)<Input value={form.remarks || ""} onChange={(e) => setField("remarks", e.target.value)} /></label>
        </>}
        {(error || dataError) && <div className="finance-error" role="alert">{error || dataError}</div>}
        <div className="ui-modal__actions">
          <Button type="button" variant="outline" onClick={() => { setFormKind(null); setEditingEmployee(null); }} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy} loadingText="Saving..." disabled={(formKind === "salary" && (!employees.rows.some((employee: Row) => employee.is_active !== false) || !periodForSelectedAcademicYear)) || (formKind === "payment" && !recordOptions.length)}>{formKind === "employee" ? (editingEmployee ? "Save Changes" : "Add Employee") : "Save Record"}</Button>
        </div>
      </form>
    </Modal>
    <ConfirmDialog open={Boolean(pendingStatusEmployee)} title="Deactivate employee?" message={`${pendingStatusEmployee?.full_name || "This employee"} will be marked inactive and will no longer appear in active employee pickers. Existing payroll and payment history will be preserved.`} confirmLabel="Deactivate Employee" variant="danger" loading={statusBusy} onCancel={() => !statusBusy && setPendingStatusEmployee(null)} onConfirm={() => void updateEmployeeStatus()} />
  </section>;
}
