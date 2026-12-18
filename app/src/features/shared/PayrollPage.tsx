import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { PageHead, db, money, dateText, useRows, useCurrentUser, type Row } from "./OperationsShared";

type FormKind = "employee" | "period" | "salary" | "advance" | "payment" | null;
type FormState = Record<string, string>;
type CalculatedPayrollRecord = Row & {
  advanceTotal: number;
  paymentTotal: number;
  netPayable: number;
  remaining: number;
};

type PayrollTab = "payroll" | "employees" | "advances";

function yearForPeriod(period?: Row) {
  if (!period) return "";
  if (period.name) return String(period.name);
  if (period.start_date) return String(new Date(`${period.start_date}T00:00:00`).getFullYear());
  return "";
}

export function PayrollPage({ initialTab = "payroll" }: { initialTab?: PayrollTab }) {
  const userId = useCurrentUser();
  const employees = useRows("employees", "*", "created_at");
  const periods = useRows("payroll_periods", "*", "created_at");
  const academicYears = useRows("academic_years", "id,name,year,is_current,archived_at", "year");
  const records = useRows("payroll_records", "*,employees(full_name,employee_code),payroll_periods(name)", "created_at");
  const advances = useRows("salary_advances", "*", "released_at");
  const payments = useRows("payroll_payments", "*", "paid_at");
  const [formKind, setFormKind] = useState<FormKind>(null);
  const [form, setForm] = useState<FormState>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [activeTab] = useState<PayrollTab>(initialTab);
  const currentYear = new Date().getFullYear();
  const currentAcademicYear = academicYears.rows.find((year: Row) => year.is_current && !year.archived_at) || academicYears.rows.find((year: Row) => !year.archived_at);
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState("");
  const selectedAcademicYear = academicYears.rows.find((year: Row) => year.id === selectedAcademicYearId) || currentAcademicYear;
  const selectedAcademicYearLabel = selectedAcademicYear?.name || String(selectedAcademicYear?.year || currentYear);
  const loading = employees.loading || periods.loading || academicYears.loading || records.loading || advances.loading || payments.loading;
  const dataError = [employees.error, periods.error, records.error, advances.error, payments.error].find(Boolean) || "";

  const calculated = useMemo<CalculatedPayrollRecord[]>(() => records.rows.map((record: Row): CalculatedPayrollRecord => {
    const recordAdvances = advances.rows.filter((row: Row) => row.payroll_record_id === record.id).reduce((sum: number, row: Row) => sum + Number(row.amount || 0), 0);
    const recordPayments = payments.rows.filter((row: Row) => row.payroll_record_id === record.id).reduce((sum: number, row: Row) => sum + Number(row.amount || 0), 0);
    const gross = Number(record.gross_salary || 0);
    const deductions = Number(record.other_deductions || 0);
    const net = Math.max(0, gross - deductions - recordAdvances);
    return { ...record, advanceTotal: recordAdvances, paymentTotal: recordPayments, netPayable: net, remaining: Math.max(0, net - recordPayments) };
  }), [records.rows, advances.rows, payments.rows]);

  const periodForSelectedAcademicYear = periods.rows.find((period: Row) => {
    const label = String(selectedAcademicYear?.name || selectedAcademicYear?.year || "");
    const periodYear = period.start_date ? String(new Date(`${period.start_date}T00:00:00`).getFullYear()) : (String(period.name || "").match(/20\d{2}/)?.[0] || "");
    return period.name === label || periodYear === String(selectedAcademicYear?.year || label);
  });
  const yearRecords = calculated.filter((record) => record.payroll_period_id === periodForSelectedAcademicYear?.id);
  const totalGross = yearRecords.reduce((sum, row) => sum + Number(row.gross_salary || 0), 0);
  const totalAdvances = yearRecords.reduce((sum, row) => sum + row.advanceTotal, 0);
  const totalPaid = yearRecords.reduce((sum, row) => sum + row.paymentTotal, 0);
  const totalRemaining = yearRecords.reduce((sum, row) => sum + row.remaining, 0);

  function open(kind: Exclude<FormKind, null>, record?: Row) {
    setError("");
    const today = new Date().toISOString().slice(0, 10);
    setForm(kind === "advance" || kind === "payment" ? { payroll_record_id: String(record?.id || ""), date: today, method: "Cash" } : kind === "salary" ? { payroll_period_id: String(periods.rows[0]?.id || ""), employee_id: String(employees.rows[0]?.id || ""), gross_salary: "", other_deductions: "0" } : kind === "period" ? { start_date: today, end_date: today } : {});
    setFormKind(kind);
  }
  function setField(key: string, value: string) { setForm((current) => ({ ...current, [key]: value })); }

  async function refreshAll() { await Promise.all([employees.refresh(), periods.refresh(), academicYears.refresh(), records.refresh(), advances.refresh(), payments.refresh()]); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const client = db();
      if (formKind === "employee") {
        if (!form.full_name?.trim()) throw new Error("Enter the employee's full name.");
        const { error: e } = await client.from("employees").insert({ employee_code: form.employee_code?.trim() || null, full_name: form.full_name.trim(), position: form.position?.trim() || null, contact_number: form.contact_number?.trim() || null, recorded_by: userId });
        if (e) throw e;
      } else if (formKind === "period") {
        if (!form.name?.trim()) throw new Error("Enter the payroll year.");
        if (form.end_date < form.start_date) throw new Error("End date cannot be earlier than start date.");
        const { error: e } = await client.from("payroll_periods").insert({ name: form.name.trim(), start_date: form.start_date, end_date: form.end_date, remarks: form.remarks?.trim() || null, created_by: userId });
        if (e) throw e;
      } else if (formKind === "salary") {
        const amount = Number(form.gross_salary);
        const deductions = Number(form.other_deductions || 0);
        if (!form.employee_id || !form.payroll_period_id) throw new Error("Select an employee and payroll period.");
        if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(deductions) || deductions < 0 || deductions > amount) throw new Error("Enter valid salary and deduction amounts.");
        const { error: e } = await client.from("payroll_records").insert({ employee_id: form.employee_id, payroll_period_id: form.payroll_period_id, gross_salary: amount, other_deductions: deductions, remarks: form.remarks?.trim() || null, created_by: userId });
        if (e) throw e;
      } else if (formKind === "advance" || formKind === "payment") {
        const amount = Number(form.amount);
        if (!form.payroll_record_id || !Number.isFinite(amount) || amount <= 0) throw new Error("Select a payroll record and enter a valid amount.");
        const payload = { payroll_record_id: form.payroll_record_id, amount, [formKind === "advance" ? "released_at" : "paid_at"]: form.date, payment_method: form.method || "Cash", reference_number: form.reference_number?.trim() || null, remarks: form.remarks?.trim() || null, recorded_by: userId };
        const { error: e } = await client.from(formKind === "advance" ? "salary_advances" : "payroll_payments").insert(payload);
        if (e) throw e;
      }
      setFormKind(null); setForm({}); await refreshAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save payroll record.");
    } finally { setBusy(false); }
  }

  const recordOptions = calculated.filter((r) => r.remaining > 0);
  const selectedRecord = calculated.find((r) => r.id === form.payroll_record_id);

  const pageHeading = activeTab === "employees"
    ? { title: "Employees", subtitle: "Maintain employee profiles and employment information. Employee records do not require SCAG login accounts." }
    : activeTab === "advances"
      ? { title: "Salary Advances", subtitle: "Record each advance when it is released. Saved advances are immediately deducted from the employee's remaining seasonal salary." }
      : { title: "Payroll", subtitle: "Manage graduation-season salaries, calculate deductions, and record final or partial salary settlements." };
  const pageActions = activeTab === "employees"
    ? <Button onClick={() => open("employee")}>＋ Add Employee</Button>
    : activeTab === "advances"
      ? <Button onClick={() => open("advance")}>＋ Record Advance</Button>
      : <div className="payroll-actions"><Button variant="outline" onClick={() => open("period")}>＋ Add Year</Button><Button onClick={() => open("salary")}>＋ Set Salary</Button></div>;

  return <section className="page-container ops-page payroll-page">
    <PageHead title={pageHeading.title} subtitle={pageHeading.subtitle} action={pageActions} />
    {(error || dataError) && <div className="finance-error" role="alert">{error || dataError}</div>}
    {activeTab === "payroll" && <div className="finance-summary-grid payroll-summary-grid">
      <article className="finance-summary-card"><span>Expected Payroll</span><strong>{money(totalGross)}</strong><small>Total gross salary recorded</small></article>
      <article className="finance-summary-card"><span>Advances Released</span><strong>{money(totalAdvances)}</strong><small>Automatically deducted from salary</small></article>
      <article className="finance-summary-card"><span>Final Payments</span><strong>{money(totalPaid)}</strong><small>Payments made after advances</small></article>
      <article className="finance-summary-card"><span>Remaining Payable</span><strong>{money(totalRemaining)}</strong><small>Outstanding employee balances</small></article>
    </div>}

    {activeTab === "payroll" && <section className="finance-panel payroll-panel"><div className="finance-panel-heading"><div><h2>Payroll settlements</h2><p>Gross salary less recorded advances and other deductions, then less final payments already made.</p></div><label className="payroll-year-filter">Academic Year<Select value={selectedAcademicYear?.id || ""} onChange={(e) => setSelectedAcademicYearId(e.target.value)}>{academicYears.rows.filter((year: Row) => !year.archived_at).map((year: Row) => <option key={year.id} value={year.id}>{year.name || year.year}{year.is_current ? " (Current)" : ""}</option>)}</Select></label></div>
      <div className="ops-table-wrap payroll-desktop-table"><table className="ops-table"><thead><tr><th>Employee</th><th>Year</th><th>Gross Salary</th><th>Advances</th><th>Net Payable</th><th>Paid</th><th>Remaining</th><th>Actions</th></tr></thead><tbody>{yearRecords.map((r) => <tr key={r.id}><td><strong>{r.employees?.full_name || "Employee"}</strong><small>{r.employees?.employee_code || "—"}</small></td><td>{yearForPeriod(periods.rows.find((period: Row) => period.id === r.payroll_period_id)) || "—"}</td><td>{money(r.gross_salary)}</td><td>{money(r.advanceTotal)}</td><td>{money(r.netPayable)}</td><td>{money(r.paymentTotal)}</td><td><strong>{money(r.remaining)}</strong></td><td><div className="payroll-row-actions"><Button variant="outline" disabled={r.remaining <= 0} onClick={() => open("advance", r)}>Record Advance</Button><Button disabled={r.remaining <= 0} onClick={() => open("payment", r)}>Settle</Button></div></td></tr>)}{!loading && !yearRecords.length && <tr><td colSpan={8} className="ops-no-records">No payroll records for {selectedAcademicYearLabel}. Add salaries using the employee table below.</td></tr>}</tbody></table></div>
      <div className="finance-mobile-records payroll-mobile-records">{yearRecords.map((r) => <article className="finance-mobile-record" key={r.id}><div className="finance-mobile-record__top"><div><strong>{r.employees?.full_name || "Employee"}</strong><span>{r.payroll_periods?.name || "—"}</span></div><strong className="finance-mobile-amount">{money(r.remaining)}</strong></div><div className="payroll-mobile-metrics"><div><small>Gross salary</small><strong>{money(r.gross_salary)}</strong></div><div><small>Advances</small><strong>{money(r.advanceTotal)}</strong></div><div><small>Net payable</small><strong>{money(r.netPayable)}</strong></div><div><small>Paid</small><strong>{money(r.paymentTotal)}</strong></div></div><div className="payroll-row-actions"><Button variant="outline" disabled={r.remaining <= 0} onClick={() => open("advance", r)}>Record Advance</Button><Button disabled={r.remaining <= 0} onClick={() => open("payment", r)}>Settle</Button></div></article>)}{!loading && !yearRecords.length && <p className="finance-mobile-empty">No payroll records for {selectedAcademicYearLabel}.</p>}</div>
    </section>}

    {activeTab === "payroll" && <section className="finance-panel payroll-panel"><div className="finance-panel-heading"><div><h2>Employee salary setup</h2><p>Set a salary for an employee for {selectedAcademicYearLabel}.</p></div></div><div className="ops-table-wrap payroll-desktop-table"><table className="ops-table"><thead><tr><th>Employee</th><th>Position</th><th>Salary for academic year</th><th>Action</th></tr></thead><tbody>{employees.rows.filter((employee: Row) => employee.is_active !== false).map((employee: Row) => { const existing = yearRecords.find((record: Row) => record.employee_id === employee.id); return <tr key={employee.id}><td><strong>{employee.full_name}</strong><small>{employee.employee_code || "—"}</small></td><td>{employee.position || "—"}</td><td>{existing ? money(existing.gross_salary) : <span className="ops-pill">Not set</span>}</td><td>{existing ? "Salary recorded" : <Button disabled={!periodForSelectedAcademicYear} onClick={() => { open("salary"); setForm({ payroll_period_id: String(periodForSelectedAcademicYear?.id || ""), employee_id: employee.id, gross_salary: "", other_deductions: "0" }); }}>Set Salary</Button>}</td></tr>; })}{!employees.loading && !employees.rows.length && <tr><td colSpan={4} className="ops-no-records">No employees registered.</td></tr>}</tbody></table></div><div className="finance-mobile-records">{employees.rows.filter((employee: Row) => employee.is_active !== false).map((employee: Row) => { const existing = yearRecords.find((record: Row) => record.employee_id === employee.id); return <article className="finance-mobile-record" key={employee.id}><div className="finance-mobile-record__top"><div><strong>{employee.full_name}</strong><span>{employee.position || "Employee"}</span></div><strong>{existing ? money(existing.gross_salary) : "Not set"}</strong></div>{!existing && <Button disabled={!periodForSelectedAcademicYear} onClick={() => { open("salary"); setForm({ payroll_period_id: String(periodForSelectedAcademicYear?.id || ""), employee_id: employee.id, gross_salary: "", other_deductions: "0" }); }}>Set Salary</Button>}</article>; })}</div></section>}

    {activeTab === "advances" && <section className="finance-panel payroll-panel"><div className="finance-panel-heading"><div><h2>Salary advances</h2><p>Every saved advance is recorded as released immediately and deducted from the employee's remaining salary.</p></div></div><div className="ops-table-wrap payroll-desktop-table"><table className="ops-table"><thead><tr><th>Employee</th><th>Year</th><th>Amount</th><th>Date Released</th><th>Method</th><th>Reference</th><th>Recorded By</th></tr></thead><tbody>{advances.rows.map((a) => { const r = calculated.find((item) => item.id === a.payroll_record_id); return <tr key={a.id}><td>{r?.employees?.full_name || "Employee"}</td><td>{r?.payroll_periods?.name || "—"}</td><td><strong>{money(a.amount)}</strong></td><td>{dateText(a.released_at)}</td><td>{a.payment_method}</td><td>{a.reference_number || "—"}</td><td>{a.recorded_by || "—"}</td></tr>; })}{!loading && !advances.rows.length && <tr><td colSpan={7} className="ops-no-records">No salary advances recorded.</td></tr>}</tbody></table></div><div className="finance-mobile-records">{advances.rows.map((a) => { const r = calculated.find((item) => item.id === a.payroll_record_id); return <article className="finance-mobile-record" key={a.id}><div className="finance-mobile-record__top"><div><strong>{r?.employees?.full_name || "Employee"}</strong><span>{r?.payroll_periods?.name || "—"}</span></div><strong className="finance-mobile-amount">{money(a.amount)}</strong></div><div className="finance-mobile-record__meta"><span>{dateText(a.released_at)}</span><span>{a.payment_method}</span></div>{a.reference_number && <small>Reference: {a.reference_number}</small>}</article>; })}{!loading && !advances.rows.length && <p className="finance-mobile-empty">No salary advances recorded.</p>}</div></section>}

    {activeTab === "employees" && <section className="finance-panel payroll-panel"><div className="finance-panel-heading"><div><h2>Employee directory</h2><p>Employees are separate from system user accounts. They do not need a SCAG login.</p></div><Button onClick={() => open("employee")}>＋ Add Employee</Button></div><div className="ops-table-wrap payroll-desktop-table"><table className="ops-table"><thead><tr><th>Employee ID</th><th>Full Name</th><th>Position</th><th>Contact</th><th>Status</th></tr></thead><tbody>{employees.rows.map((e) => <tr key={e.id}><td>{e.employee_code || "—"}</td><td><strong>{e.full_name}</strong></td><td>{e.position || "—"}</td><td>{e.contact_number || "—"}</td><td>{e.is_active === false ? "Inactive" : "Active"}</td></tr>)}{!loading && !employees.rows.length && <tr><td colSpan={5} className="ops-no-records">No employees registered.</td></tr>}</tbody></table></div><div className="finance-mobile-records">{employees.rows.map((e) => <article className="finance-mobile-record" key={e.id}><div className="finance-mobile-record__top"><div><strong>{e.full_name}</strong><span>{e.position || "Employee"}</span></div><span className="ops-pill ops-pill--paid">{e.is_active === false ? "Inactive" : "Active"}</span></div><div className="finance-mobile-record__meta"><span>{e.employee_code || "No employee ID"}</span><span>{e.contact_number || "No contact"}</span></div></article>)}{!loading && !employees.rows.length && <p className="finance-mobile-empty">No employees registered.</p>}</div></section>}

    <Modal open={Boolean(formKind)} title={formKind === "employee" ? "Add employee" : formKind === "period" ? "Add academic year payroll period" : formKind === "salary" ? "Set employee salary" : formKind === "advance" ? "Record salary advance" : "Record final salary payment"} description={formKind === "advance" ? "This advance is recorded as released immediately and deducted from the employee's remaining salary." : undefined} onClose={() => !busy && setFormKind(null)}>
      <form className="finance-form" onSubmit={save}>
        {formKind === "employee" && <><label>Full name<Input value={form.full_name || ""} onChange={(e) => setField("full_name", e.target.value)} required /></label><label>Employee ID (optional)<Input value={form.employee_code || ""} onChange={(e) => setField("employee_code", e.target.value)} /></label><label>Position<Input value={form.position || ""} onChange={(e) => setField("position", e.target.value)} /></label><label>Contact number<Input value={form.contact_number || ""} onChange={(e) => setField("contact_number", e.target.value)} /></label></>}
        {formKind === "period" && <><label>Year<Input value={form.name || ""} onChange={(e) => setField("name", e.target.value)} placeholder="e.g. 2026" required /></label><label>Start date<Input type="date" value={form.start_date || ""} onChange={(e) => setField("start_date", e.target.value)} required /></label><label>End date<Input type="date" value={form.end_date || ""} onChange={(e) => setField("end_date", e.target.value)} required /></label><label>Remarks<Input value={form.remarks || ""} onChange={(e) => setField("remarks", e.target.value)} /></label></>}
        {formKind === "salary" && <><label>Employee<Select value={form.employee_id || ""} onChange={(e) => setField("employee_id", e.target.value)} required><option value="">Select employee</option>{employees.rows.filter((e) => e.is_active !== false).map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</Select></label><label>Year<Select value={form.payroll_period_id || ""} onChange={(e) => setField("payroll_period_id", e.target.value)} required><option value="">Select year</option>{periods.rows.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></label><label>Gross salary (₱)<Input type="number" min="0.01" step="0.01" value={form.gross_salary || ""} onChange={(e) => setField("gross_salary", e.target.value)} required /></label><label>Other deductions (₱)<Input type="number" min="0" step="0.01" value={form.other_deductions || "0"} onChange={(e) => setField("other_deductions", e.target.value)} /></label><label>Remarks<Input value={form.remarks || ""} onChange={(e) => setField("remarks", e.target.value)} /></label></>}
        {(formKind === "advance" || formKind === "payment") && <><label>Employee and academic year<Select value={form.payroll_record_id || ""} onChange={(e) => setField("payroll_record_id", e.target.value)} required><option value="">Select payroll record</option>{recordOptions.map((r) => <option key={r.id} value={r.id}>{r.employees?.full_name} · {r.payroll_periods?.name} · Remaining {money(r.remaining)}</option>)}</Select></label>{selectedRecord && <div className="payroll-balance-hint"><span>Remaining before this transaction</span><strong>{money(selectedRecord.remaining)}</strong></div>}<label>Amount (₱)<Input type="number" min="0.01" step="0.01" max={selectedRecord?.remaining} value={form.amount || ""} onChange={(e) => setField("amount", e.target.value)} required /></label><label>{formKind === "advance" ? "Date released" : "Payment date"}<Input type="date" value={form.date || ""} onChange={(e) => setField("date", e.target.value)} required /></label><label>Payment method<Select value={form.method || "Cash"} onChange={(e) => setField("method", e.target.value)}><option>Cash</option><option>GCash</option><option>Bank Transfer</option><option>Other</option></Select></label><label>Reference number (optional)<Input value={form.reference_number || ""} onChange={(e) => setField("reference_number", e.target.value)} /></label><label>Remarks (optional)<Input value={form.remarks || ""} onChange={(e) => setField("remarks", e.target.value)} /></label></>}
        {(error || dataError) && <div className="finance-error" role="alert">{error || dataError}</div>}
        <div className="ui-modal__actions"><Button type="button" variant="outline" onClick={() => setFormKind(null)} disabled={busy}>Cancel</Button><Button type="submit" loading={busy} disabled={(formKind === "salary" && (!employees.rows.length || !periods.rows.length)) || ((formKind === "advance" || formKind === "payment") && !recordOptions.length)}>Save Record</Button></div>
      </form>
    </Modal>
  </section>;
}
