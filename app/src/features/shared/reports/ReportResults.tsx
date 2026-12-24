import type { ReportRow } from "./reports.utils";
import { PageSkeleton } from "../../../components/ui/AsyncState";

type Props = {
  columns: string[];
  rows: ReportRow[];
  loading: boolean;
  generated: boolean;
  reportLabel: string;
};

export function ReportResults({ columns, rows, loading, generated, reportLabel }: Props) {
  return (
    <section className="panel reports-results">
      <div className="panel-heading">
        <h2>{reportLabel}</h2>
        <span>{generated ? `${rows.length.toLocaleString()} records` : "Not generated"}</span>
      </div>
      {loading ? (
        <PageSkeleton variant="report" label="Generating report" />
      ) : !generated ? (
        <div className="empty-state">Choose a report and select Generate report. Date filters apply to date-based reports; inventory and current student listings show the current active records.</div>
      ) : !rows.length ? (
        <div className="empty-state">No records matched the selected report and date range.</div>
      ) : (
        <div className="reports-table-wrap">
          <table className="reports-table">
            <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
            <tbody>
              {rows.slice(0, 250).map((row, index) => (
                <tr key={index}>{columns.map((column) => <td key={column}>{row[column] === null ? "—" : String(row[column])}</td>)}</tr>
              ))}
            </tbody>
          </table>
          {rows.length > 250 && <p className="reports-note">Showing first 250 rows on screen. CSV export includes all {rows.length.toLocaleString()} records.</p>}
        </div>
      )}
    </section>
  );
}
