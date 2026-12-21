import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { AnimatedCounter } from "../../components/ui/AnimatedCounter";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { db, money, dateText, useRows, useCurrentUser, PageHead, loadSchoolYearOptions, type Row } from "./OperationsShared";
type FinanceForm = { school_academic_year_id?: string; amount?: string; payment_method_id?: string; paid_at?: string; description?: string; expense_category_id?: string; incurred_on?: string; remarks?: string };
type FinanceSchoolTotal = {
  key: string;
  school_academic_year_id: string;
  school_id: string;
  academic_year_id: string;
  school_name: string;
  academic_year_name: string;
  rental_price: number;
  student_count: number;
  expected: number;
};

export function FinancePage({ initialSection }: { initialSection?: "receivables" | "payments" | "expenses" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const routeSection = location.pathname.endsWith("/payments") ? "payments" : location.pathname.endsWith("/expenses") ? "expenses" : "receivables";
  const userId = useCurrentUser();
  const payments = useRows("payments", "*", "paid_at");
  const methods = useRows("payment_methods");
  const profiles = useRows("profiles", "id,display_name,username");
  const expenses = useRows("expenses", "*", "incurred_on");
  const categories = useRows("expense_categories");
  const payrollRecords = useRows("payroll_records", "gross_salary");
  const payrollAdvances = useRows("salary_advances", "amount");
  const payrollPayments = useRows("payroll_payments", "amount");
  const [modal, setModal] = useState<"payment" | "expense" | "">("");
  const [activeSection, setActiveSection] = useState<"receivables" | "payments" | "expenses">(initialSection || routeSection);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [form, setForm] = useState<FinanceForm>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setActiveSection(initialSection || routeSection); }, [initialSection, routeSection]);
  const [schoolYearOptions, setSchoolYearOptions] = useState<Row[]>([]);
  const [schoolYearLoading, setSchoolYearLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void loadSchoolYearOptions().then(({ rows, error: loadError }) => {
      if (!alive) return;
      setSchoolYearOptions(rows);
      if (loadError) setError(loadError);
      setSchoolYearLoading(false);
    }).catch((cause) => {
      if (!alive) return;
      setError(cause instanceof Error ? cause.message : "Unable to load school pricing and student totals.");
      setSchoolYearLoading(false);
    });
    return () => { alive = false; };
  }, []);

  // Several graduation-level assignments may belong to the same school/year.
  // Collapse them so the one school price is multiplied by the combined student count.
  const schoolTotals = useMemo<FinanceSchoolTotal[]>(() => {
    const grouped = new Map<string, Omit<FinanceSchoolTotal, "expected">>();
    for (const option of schoolYearOptions) {
      const key = `${option.school_id}:${option.academic_year_id}`;
      const current = grouped.get(key) ?? {
        key, school_academic_year_id: option.legacy_id,
        school_id: option.school_id, academic_year_id: option.academic_year_id,
        school_name: option.schools?.name || "School",
        academic_year_name: option.academic_years?.name || "—",
        rental_price: Number(option.rental_price || 0), student_count: 0,
      };
      current.student_count += Number(option.student_count || 0);
      if (Number(option.rental_price || 0) > 0) current.rental_price = Number(option.rental_price);
      grouped.set(key, current);
    }
    return [...grouped.values()].map((row) => ({ ...row, expected: row.rental_price * row.student_count }));
  }, [schoolYearOptions]);

  const paymentsBySchoolYear = useMemo(() => {
    const totals = new Map<string, number>();
    for (const payment of payments.rows) {
      if (payment.school_academic_year_id) {
        const key = String(payment.school_academic_year_id);
        totals.set(key, (totals.get(key) || 0) + Number(payment.amount || 0));
      }
    }
    return totals;
  }, [payments.rows]);
  const expectedRows: Array<FinanceSchoolTotal & { amountPaid: number }> = schoolTotals.map((row) => ({
    ...row,
    amountPaid: paymentsBySchoolYear.get(String(row.school_academic_year_id)) || 0,
  }));
  const expected = expectedRows.reduce((sum, row) => sum + row.expected, 0);
  const paid = expectedRows.reduce((sum, row) => sum + row.amountPaid, 0);
  // Outstanding balances must be calculated per school/year, not by subtracting
  // all collections from all expected revenue. An overpayment for one school
  // must never cancel another school's unpaid balance.
  const remaining = expectedRows.reduce(
    (sum, row) => sum + Math.max(0, row.expected - row.amountPaid),
    0,
  );
  // Only the portion of each payment that covers that school's expected amount
  // counts toward the collection progress visualization.
  const appliedPaid = expectedRows.reduce(
    (sum, row) => sum + Math.min(row.expected, Math.max(0, row.amountPaid)),
    0,
  );
  const operatingExpenseTotal = expenses.rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const payrollCostTotal = payrollRecords.rows.reduce((sum, row) => sum + Number(row.gross_salary || 0), 0);
  const payrollCashPaid = payrollAdvances.rows.reduce((sum, row) => sum + Number(row.amount || 0), 0) + payrollPayments.rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const expenseTotal = operatingExpenseTotal + payrollCostTotal;
  const projectedBalance = expected - expenseTotal;
  const actualCashBalance = paid - operatingExpenseTotal - payrollCashPaid;
  const paidPercent = expected > 0 ? Math.min(100, (appliedPaid / expected) * 100) : 0;
  const allowedPaymentMethods = methods.rows.filter((method) => {
    const name = String(method.name || "").trim().toLowerCase();
    return method.is_active !== false && (name === "cash" || name === "gcash");
  }).sort((a, b) => String(a.name).toLowerCase() === "gcash" ? -1 : String(b.name).toLowerCase() === "gcash" ? 1 : 0);
  const loading = payments.loading || methods.loading || profiles.loading || expenses.loading || categories.loading || schoolYearLoading || payrollRecords.loading || payrollAdvances.loading || payrollPayments.loading;
  const profileNames = useMemo(() => Object.fromEntries(profiles.rows.map((profile) => [profile.id, profile.display_name?.trim() || profile.username?.trim() || "User"])), [profiles.rows]);
  const receivables = expectedRows.map((row) => ({ ...row, due: Math.max(0, row.expected - row.amountPaid) })).sort((a, b) => b.due - a.due);

  function openForm(type: "payment" | "expense") {
    setError("");
    setForm(type === "payment" ? { paid_at: new Date().toISOString().slice(0, 10) } : { incurred_on: new Date().toISOString().slice(0, 10) });
    setModal(type);
  }

  // Mobile dashboard quick actions navigate to the correct finance subsection
  // with an action query. Consume it once, open the existing modal, then clean
  // the URL so refreshing the page does not unexpectedly reopen the form.
  useEffect(() => {
    const action = new URLSearchParams(location.search).get("action");
    if (routeSection === "payments" && action === "record-payment") {
      openForm("payment");
      navigate(location.pathname, { replace: true });
    } else if (routeSection === "expenses" && action === "record-expense") {
      openForm("expense");
      navigate(location.pathname, { replace: true });
    }
  }, [location.pathname, location.search, navigate, routeSection]);

  function setField(key: keyof FinanceForm, value: string) { setForm((current) => ({ ...current, [key]: value })); }

  async function saveRecord() {
    setBusy(true); setError("");
    try {
      const client = db();
      if (modal === "payment") {
        const school = expectedRows.find((row) => row.school_academic_year_id === form.school_academic_year_id);
        if (!school) throw new Error("Select a school and academic year.");
        const amount = Number(form.amount);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid payment amount.");
        const alreadyPaid = school.amountPaid;
        if (amount + alreadyPaid > school.expected) throw new Error("Payment exceeds the remaining school balance.");
        const { error: insertError } = await client.from("payments").insert({
          rental_id: null,
          school_academic_year_id: school.school_academic_year_id,
          amount,
          payment_method_id: form.payment_method_id,
          paid_at: form.paid_at ? new Date(`${form.paid_at}T12:00:00`).toISOString() : new Date().toISOString(),
          remarks: form.remarks || null,
          recorded_by: userId,
        });
        if (insertError) throw insertError;
      } else if (modal === "expense") {
        const amount = Number(form.amount);
        if (!form.description?.trim()) throw new Error("Enter an expense description.");
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid expense amount.");
        const { error: insertError } = await client.from("expenses").insert({ description: form.description.trim(), expense_category_id: form.expense_category_id || null, amount, incurred_on: form.incurred_on || new Date().toISOString().slice(0, 10), remarks: form.remarks || null, recorded_by: userId });
        if (insertError) throw insertError;
      }
      setConfirmOpen(false); setModal(""); setForm({});
      await Promise.all([payments.refresh(), expenses.refresh()]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save financial record.");
      setConfirmOpen(false);
    } finally { setBusy(false); }
  }

  return <section className="page-container ops-page finance-page">
    <PageHead title={activeSection === "payments" ? "Payment Records" : activeSection === "expenses" ? "Expense Records" : "Finance"} subtitle={activeSection === "payments" ? "Review and manage incoming school payments." : activeSection === "expenses" ? "Review and manage recorded business expenses." : "Monitor school collections, outstanding balances, and overall financial performance."} />
    <nav className="finance-tabs finance-route-tabs" aria-label="Finance pages">
      <button type="button" className={activeSection === "receivables" ? "finance-tab is-active" : "finance-tab"} aria-current={activeSection === "receivables" ? "page" : undefined} onClick={() => navigate("/finance")}>Overview</button>
      <button type="button" className={activeSection === "payments" ? "finance-tab is-active" : "finance-tab"} aria-current={activeSection === "payments" ? "page" : undefined} onClick={() => navigate("/finance/payments")}>Payment Records <span className="finance-tab-count">{payments.rows.length}</span></button>
      <button type="button" className={activeSection === "expenses" ? "finance-tab is-active" : "finance-tab"} aria-current={activeSection === "expenses" ? "page" : undefined} onClick={() => navigate("/finance/expenses")}>Expense Records <span className="finance-tab-count">{expenses.rows.length}</span></button>
    </nav>
    {error && <div className="finance-error" role="alert">{error}</div>}
    {activeSection === "receivables" && <><div className="finance-summary-grid">
      <article className="finance-summary-card"><span>Expected Money</span><strong><AnimatedCounter value={expected} prefix="₱" decimals={2} /></strong><small>Rental price × registered students</small></article>
      <article className="finance-summary-card"><span>Paid</span><strong><AnimatedCounter value={paid} prefix="₱" decimals={2} /></strong><small>Payments received</small></article>
      <article className="finance-summary-card"><span>Remaining</span><strong><AnimatedCounter value={remaining} prefix="₱" decimals={2} /></strong><small>Outstanding school balances</small></article>
      <article className="finance-summary-card"><span>Expenses</span><strong><AnimatedCounter value={expenseTotal} prefix="₱" decimals={2} /></strong><small>Operating expenses + gross payroll</small></article>
    </div>
    <div className="finance-overview-grid">
      <section className="finance-panel finance-collection-panel"><div className="finance-panel-heading"><div><h2>Collection status</h2><p>Paid and remaining as a share of expected collections</p></div><strong>{paidPercent.toFixed(1)}% paid</strong></div><div className="finance-chart-layout"><div className="finance-donut finance-donut--animated" role="img" aria-label={`${paidPercent.toFixed(1)} percent paid`}><svg viewBox="0 0 120 120" aria-hidden="true"><circle className="finance-donut-track" cx="60" cy="60" r="45" /><circle className="finance-donut-progress" cx="60" cy="60" r="45" style={{ "--target-offset": String((1 - paidPercent / 100) * 282.743) } as React.CSSProperties} /></svg><div><strong><AnimatedCounter value={paidPercent} suffix="%" /></strong><span>Collected</span></div></div><div className="finance-legend"><div><i className="paid-dot"/><span>Applied to expected</span><strong>{money(appliedPaid)}</strong></div><div><i className="remaining-dot"/><span>Remaining</span><strong><AnimatedCounter value={remaining} prefix="₱" decimals={2} /></strong></div><div><i className="expense-dot"/><span>Expenses</span><strong><AnimatedCounter value={expenseTotal} prefix="₱" decimals={2} /></strong></div></div></div></section>
      <section className="finance-panel finance-balance-panel"><div className="finance-panel-heading"><div><h2>Balance overview</h2><p>Includes employee salary costs and recorded cash releases.</p></div></div><div className="finance-balance-row"><span>Projected Balance</span><strong><AnimatedCounter value={projectedBalance} prefix="₱" decimals={2} /></strong><small>Expected Money − operating expenses − gross payroll</small></div><div className="finance-balance-row"><span>Actual Cash Balance</span><strong><AnimatedCounter value={actualCashBalance} prefix="₱" decimals={2} /></strong><small>Collections − operating expenses − advances − final payroll payments</small></div></section>
    </div></>}
    <section className="finance-records-section" aria-label="Finance records">
      {/* Record pages are separate routes; the overview keeps receivables as its primary table. */}
      {activeSection === "receivables" && <section className="finance-panel finance-records-panel" role="tabpanel" id="finance-panel-receivables" aria-labelledby="finance-tab-receivables">
        <div className="finance-panel-heading"><div><h2>Receivables by school</h2><p>Expected collections based on configured school prices and registered students.</p></div></div>
        <div className="ops-table-wrap finance-desktop-records"><table className="ops-table"><thead><tr><th>School</th><th>Academic Year</th><th>Students</th><th>Price / Student</th><th>Expected</th><th>Paid</th><th>Remaining</th><th>Status</th></tr></thead><tbody>{receivables.map((row) => <tr key={row.key}><td>{row.school_name}</td><td>{row.academic_year_name}</td><td>{row.student_count}</td><td>{money(row.rental_price)}</td><td>{money(row.expected)}</td><td>{money(row.amountPaid)}</td><td>{money(row.due)}</td><td><span className={`ops-pill ${row.due <= 0 ? "ops-pill--paid" : row.amountPaid > 0 ? "ops-pill--partially-paid" : "ops-pill--unpaid"}`}>{row.due <= 0 ? "Paid" : row.amountPaid > 0 ? "Partially paid" : "Unpaid"}</span></td></tr>)}{!loading && receivables.length === 0 && <tr><td colSpan={8} className="ops-no-records">No school prices or registered students found yet.</td></tr>}</tbody></table></div>
        <div className="finance-mobile-records" aria-label="Receivables by school">{receivables.map((row) => <article className="finance-mobile-record" key={row.key}><div className="finance-mobile-record__top"><div><strong>{row.school_name}</strong><span>{row.academic_year_name}</span></div><span className={`ops-pill ${row.due <= 0 ? "ops-pill--paid" : row.amountPaid > 0 ? "ops-pill--partially-paid" : "ops-pill--unpaid"}`}>{row.due <= 0 ? "Paid" : row.amountPaid > 0 ? "Partially paid" : "Unpaid"}</span></div><div className="finance-mobile-record__metrics"><div><small>Remaining</small><strong>{money(row.due)}</strong></div><div><small>Expected</small><strong>{money(row.expected)}</strong></div><div><small>Paid</small><strong>{money(row.amountPaid)}</strong></div><div><small>Students</small><strong>{row.student_count}</strong></div></div><details><summary>Pricing details</summary><p>Price per student: <strong>{money(row.rental_price)}</strong></p></details></article>)}{!loading && receivables.length === 0 && <p className="finance-mobile-empty">No school prices or registered students found yet.</p>}</div>
      </section>}

      {activeSection === "payments" && <section className="finance-panel finance-records-panel" role="tabpanel" id="finance-panel-payments" aria-labelledby="finance-tab-payments">
        <div className="finance-panel-heading"><div><h2>Payment records</h2><p>Payments recorded directly against a school and academic year.</p></div><Button onClick={() => openForm("payment")}>＋ Record Payment</Button></div>
        <div className="ops-table-wrap finance-desktop-records"><table className="ops-table"><thead><tr><th>School</th><th>Academic Year</th><th>Amount</th><th>Date</th><th>Method</th><th>Submitted By</th><th>Remarks</th></tr></thead><tbody>{payments.rows.map((payment) => { const school = expectedRows.find((row) => row.school_academic_year_id === payment.school_academic_year_id); return <tr key={payment.id}><td>{school?.school_name || "Historical rental payment"}</td><td>{school?.academic_year_name || "—"}</td><td>{money(payment.amount)}</td><td>{dateText(payment.paid_at)}</td><td>{methods.rows.find((method) => method.id === payment.payment_method_id)?.name || "—"}</td><td>{profileNames[payment.recorded_by] || "—"}</td><td>{payment.remarks || "—"}</td></tr>; })}{!loading && payments.rows.length === 0 && <tr><td colSpan={7} className="ops-no-records">No payment records found.</td></tr>}</tbody></table></div>
        <div className="finance-mobile-records">{payments.rows.map((payment) => { const school = expectedRows.find((row) => row.school_academic_year_id === payment.school_academic_year_id); const method = methods.rows.find((entry) => entry.id === payment.payment_method_id)?.name || "—"; return <article className="finance-mobile-record" key={payment.id}><div className="finance-mobile-record__top"><div><strong>{school?.school_name || "Historical rental payment"}</strong><span>{school?.academic_year_name || "No academic year"}</span></div><strong className="finance-mobile-amount">{money(payment.amount)}</strong></div><div className="finance-mobile-record__meta"><span>{dateText(payment.paid_at)}</span><span>{method}</span><span>Submitted by: {profileNames[payment.recorded_by] || "—"}</span></div>{payment.remarks && <details><summary>Remarks</summary><p>{payment.remarks}</p></details>}</article>; })}{!loading && payments.rows.length === 0 && <p className="finance-mobile-empty">No payment records found.</p>}</div>
      </section>}

      {activeSection === "expenses" && <section className="finance-panel finance-records-panel" role="tabpanel" id="finance-panel-expenses" aria-labelledby="finance-tab-expenses">
        <div className="finance-panel-heading"><div><h2>Expense history</h2><p>Recorded business expenses, grouped by the date incurred.</p></div><Button onClick={() => openForm("expense")}>＋ Record Expense</Button></div>
        <div className="ops-table-wrap finance-desktop-records"><table className="ops-table"><thead><tr><th>Description</th><th>Category</th><th>Amount</th><th>Date</th><th>Remarks</th></tr></thead><tbody>{expenses.rows.map((expense) => <tr key={expense.id}><td>{expense.description}</td><td>{categories.rows.find((category) => category.id === expense.expense_category_id)?.name || "—"}</td><td>{money(expense.amount)}</td><td>{dateText(expense.incurred_on)}</td><td>{expense.remarks || "—"}</td></tr>)}{!loading && expenses.rows.length === 0 && <tr><td colSpan={5} className="ops-no-records">No expenses recorded yet.</td></tr>}</tbody></table></div>
        <div className="finance-mobile-records">{expenses.rows.map((expense) => <article className="finance-mobile-record" key={expense.id}><div className="finance-mobile-record__top"><div><strong>{expense.description}</strong><span>{categories.rows.find((category) => category.id === expense.expense_category_id)?.name || "Uncategorized"}</span></div><strong className="finance-mobile-amount">{money(expense.amount)}</strong></div><div className="finance-mobile-record__meta"><span>{dateText(expense.incurred_on)}</span></div>{expense.remarks && <details><summary>Remarks</summary><p>{expense.remarks}</p></details>}</article>)}{!loading && expenses.rows.length === 0 && <p className="finance-mobile-empty">No expenses recorded yet.</p>}</div>
      </section>}
    </section>
    <Modal open={Boolean(modal)} title={modal === "payment" ? "Record school payment" : "Record expense"} description={modal === "payment" ? "Record a collection directly against a school and academic year." : "Add a business expense to the financial records."} onClose={() => !busy && setModal("")}>
      {modal === "payment" ? <form className="finance-form" onSubmit={(event) => { event.preventDefault(); setConfirmOpen(true); }}>
        {expectedRows.length === 0 && <div className="finance-error" role="status">No school-year assignments are available. Set up the school, academic year, rental price, and registered students first.</div>}
        <FormField label="School & academic year" htmlFor="finance-school-year"><Select id="finance-school-year" value={form.school_academic_year_id || ""} onChange={(event) => setField("school_academic_year_id", event.target.value)} required disabled={!expectedRows.length}><option value="">Select school and academic year</option>{expectedRows.map((row) => <option key={row.key} value={row.school_academic_year_id}>{row.school_name} · {row.academic_year_name} · Balance {money(Math.max(0, row.expected - row.amountPaid))}</option>)}</Select></FormField>
        <FormField label="Amount (₱)" htmlFor="finance-payment-amount"><Input id="finance-payment-amount" type="number" min="0.01" step="0.01" value={form.amount || ""} onChange={(event) => setField("amount", event.target.value)} required /></FormField>
        <FormField label="Payment method" htmlFor="finance-method"><Select id="finance-method" value={form.payment_method_id || ""} onChange={(event) => setField("payment_method_id", event.target.value)} required><option value="">Select payment method</option>{allowedPaymentMethods.map((method) => <option key={method.id} value={method.id}>{String(method.name).trim().toLowerCase() === "gcash" ? "GCash" : "Cash"}</option>)}</Select>{allowedPaymentMethods.length === 0 && <small className="finance-field-hint">Payment methods are not configured yet. Apply the latest Finance migration.</small>}</FormField>
        <FormField label="Payment date" htmlFor="finance-paid-at"><Input id="finance-paid-at" type="date" value={form.paid_at || ""} onChange={(event) => setField("paid_at", event.target.value)} required /></FormField>
        <FormField label="Remarks" htmlFor="finance-payment-remarks"><Input id="finance-payment-remarks" value={form.remarks || ""} onChange={(event) => setField("remarks", event.target.value)} /></FormField>
        <div className="ui-modal__actions"><Button type="button" variant="outline" onClick={() => setModal("")}>Cancel</Button><Button type="submit" disabled={!expectedRows.length}>Review Payment</Button></div>
      </form> : <form className="finance-form" onSubmit={(event) => { event.preventDefault(); setConfirmOpen(true); }}>
        <FormField label="Description" htmlFor="finance-expense-description"><Input id="finance-expense-description" value={form.description || ""} onChange={(event) => setField("description", event.target.value)} required /></FormField>
        <FormField label="Category" htmlFor="finance-expense-category"><Select id="finance-expense-category" value={form.expense_category_id || ""} onChange={(event) => setField("expense_category_id", event.target.value)}><option value="">Uncategorized</option>{categories.rows.filter((category) => category.is_active !== false).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></FormField>
        <FormField label="Amount (₱)" htmlFor="finance-expense-amount"><Input id="finance-expense-amount" type="number" min="0.01" step="0.01" value={form.amount || ""} onChange={(event) => setField("amount", event.target.value)} required /></FormField>
        <FormField label="Date incurred" htmlFor="finance-expense-date"><Input id="finance-expense-date" type="date" value={form.incurred_on || ""} onChange={(event) => setField("incurred_on", event.target.value)} required /></FormField>
        <FormField label="Remarks" htmlFor="finance-expense-remarks"><Input id="finance-expense-remarks" value={form.remarks || ""} onChange={(event) => setField("remarks", event.target.value)} /></FormField>
        <div className="ui-modal__actions"><Button type="button" variant="outline" onClick={() => setModal("")}>Cancel</Button><Button type="submit">Review Expense</Button></div>
      </form>}
    </Modal>
    <ConfirmDialog open={confirmOpen} title={modal === "payment" ? "Confirm payment?" : "Confirm expense?"} message="Save this financial record? The Finance totals will refresh after it is saved." confirmLabel="Save Record" loading={busy} onCancel={() => !busy && setConfirmOpen(false)} onConfirm={() => void saveRecord()} />
  </section>;
}
