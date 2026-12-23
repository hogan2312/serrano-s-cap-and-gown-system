import type { Row } from "./OperationsShared";

export type CalculatedPayrollRecord = Row & {
  advanceTotal: number;
  paymentTotal: number;
  netPayable: number;
  remaining: number;
};

export function yearForPeriod(period?: Row) {
  if (!period) return "";
  if (period.name) return String(period.name);
  if (period.start_date) return String(new Date(`${period.start_date}T00:00:00`).getFullYear());
  return "";
}

export function calculatePayrollRecords(
  records: Row[],
  advances: Row[],
  payments: Row[],
): CalculatedPayrollRecord[] {
  return records.map((record: Row): CalculatedPayrollRecord => {
    const recordAdvances = advances
      .filter((row: Row) => row.payroll_record_id === record.id)
      .reduce((sum: number, row: Row) => sum + Number(row.amount || 0), 0);
    const recordPayments = payments
      .filter((row: Row) => row.payroll_record_id === record.id)
      .reduce((sum: number, row: Row) => sum + Number(row.amount || 0), 0);
    const gross = Number(record.gross_salary || 0);
    const paid = recordAdvances + recordPayments;
    return {
      ...record,
      advanceTotal: recordAdvances,
      paymentTotal: recordPayments,
      netPayable: gross,
      remaining: Math.max(0, gross - paid),
    };
  });
}

export function formatAcademicYearLabel(year?: Row) {
  const selectedYearNumber = Number(year?.year);
  if (Number.isFinite(selectedYearNumber) && selectedYearNumber > 1900) {
    return `${selectedYearNumber}–${selectedYearNumber + 1}`;
  }
  if (year?.start_date && year?.end_date) {
    return `${new Date(`${year.start_date}T00:00:00`).getFullYear()}–${new Date(`${year.end_date}T00:00:00`).getFullYear()}`;
  }
  return "Select academic year";
}
