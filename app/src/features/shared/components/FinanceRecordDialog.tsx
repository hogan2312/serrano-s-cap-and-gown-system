import { Button } from "../../../components/ui/Button";
import { FormField } from "../../../components/ui/FormField";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import { money, type Row } from "../OperationsShared";

export type FinanceForm = {
  school_academic_year_id?: string;
  amount?: string;
  payment_method_id?: string;
  paid_at?: string;
  description?: string;
  expense_category_id?: string;
  incurred_on?: string;
  remarks?: string;
};

export type FinanceSchoolTotal = {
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

type FinanceRecordDialogProps = {
  modal: "payment" | "expense" | "";
  form: FinanceForm;
  expectedRows: Array<FinanceSchoolTotal & { amountPaid: number }>;
  allowedPaymentMethods: Row[];
  categories: Row[];
  busy: boolean;
  setField: (key: keyof FinanceForm, value: string) => void;
  onClose: () => void;
  onReview: () => void;
};

export function FinanceRecordDialog({
  modal, form, expectedRows, allowedPaymentMethods, categories, busy,
  setField, onClose, onReview,
}: FinanceRecordDialogProps) {
  if (!modal) return null;
  return (
    <Modal open={Boolean(modal)} title={modal === "payment" ? "Record school payment" : "Record expense"} description={modal === "payment" ? "Record a collection directly against a school and academic year." : "Add a business expense to the financial records."} onClose={() => !busy && onClose()}>
          {modal === "payment" ? <form className="finance-form" onSubmit={(event) => { event.preventDefault(); onReview(); }}>
            {expectedRows.length === 0 && <div className="finance-error" role="status">No school-year assignments are available. Set up the school, academic year, rental price, and registered students first.</div>}
            <FormField label="School & academic year" htmlFor="finance-school-year"><Select id="finance-school-year" value={form.school_academic_year_id || ""} onChange={(event) => setField("school_academic_year_id", event.target.value)} required disabled={!expectedRows.length}><option value="">Select school and academic year</option>{expectedRows.map((row) => <option key={row.key} value={row.school_academic_year_id}>{row.school_name} · {row.academic_year_name} · Balance {money(Math.max(0, row.expected - row.amountPaid))}</option>)}</Select></FormField>
            <FormField label="Amount (₱)" htmlFor="finance-payment-amount"><Input id="finance-payment-amount" type="number" min="0.01" step="0.01" value={form.amount || ""} onChange={(event) => setField("amount", event.target.value)} required /></FormField>
            <FormField label="Payment method" htmlFor="finance-method"><Select id="finance-method" value={form.payment_method_id || ""} onChange={(event) => setField("payment_method_id", event.target.value)} required><option value="">Select payment method</option>{allowedPaymentMethods.map((method) => <option key={method.id} value={method.id}>{String(method.name).trim().toLowerCase() === "gcash" ? "GCash" : "Cash"}</option>)}</Select>{allowedPaymentMethods.length === 0 && <small className="finance-field-hint">Payment methods are not configured yet. Apply the latest Finance migration.</small>}</FormField>
            <FormField label="Payment date" htmlFor="finance-paid-at"><Input id="finance-paid-at" type="date" value={form.paid_at || ""} onChange={(event) => setField("paid_at", event.target.value)} required /></FormField>
            <FormField label="Remarks" htmlFor="finance-payment-remarks"><Input id="finance-payment-remarks" value={form.remarks || ""} onChange={(event) => setField("remarks", event.target.value)} /></FormField>
            <div className="ui-modal__actions"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!expectedRows.length}>Review Payment</Button></div>
          </form> : <form className="finance-form" onSubmit={(event) => { event.preventDefault(); onReview(); }}>
            <FormField label="Description" htmlFor="finance-expense-description"><Input id="finance-expense-description" value={form.description || ""} onChange={(event) => setField("description", event.target.value)} required /></FormField>
            <FormField label="Category" htmlFor="finance-expense-category"><Select id="finance-expense-category" value={form.expense_category_id || ""} onChange={(event) => setField("expense_category_id", event.target.value)}><option value="">Uncategorized</option>{categories.filter((category) => category.is_active !== false).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></FormField>
            <FormField label="Amount (₱)" htmlFor="finance-expense-amount"><Input id="finance-expense-amount" type="number" min="0.01" step="0.01" value={form.amount || ""} onChange={(event) => setField("amount", event.target.value)} required /></FormField>
            <FormField label="Date incurred" htmlFor="finance-expense-date"><Input id="finance-expense-date" type="date" value={form.incurred_on || ""} onChange={(event) => setField("incurred_on", event.target.value)} required /></FormField>
            <FormField label="Remarks" htmlFor="finance-expense-remarks"><Input id="finance-expense-remarks" value={form.remarks || ""} onChange={(event) => setField("remarks", event.target.value)} /></FormField>
            <div className="ui-modal__actions"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Review Expense</Button></div>
          </form>}
        </Modal>
  );
}
