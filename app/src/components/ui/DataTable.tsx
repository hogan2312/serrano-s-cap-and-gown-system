import { useEffect, useMemo, useState, type ReactNode } from "react";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
  headerClassName?: string;
};

type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  emptyMessage?: string;
  loadingMessage?: string;
  initialPageSize?: number;
  pageSizeOptions?: number[];
};

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  emptyMessage = "No records found.",
  loadingMessage = "Loading records...",
  initialPageSize = 10,
  pageSizeOptions = [5, 10, 20, 50],
}: DataTableProps<T>) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
  const visibleRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return data.slice(start, start + pageSize);
  }, [data, page, pageSize]);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  const startItem = data.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, data.length);

  function changePageSize(value: number) {
    setPageSize(value);
    setPage(1);
  }

  return (
    <section className="data-table-card" aria-label="Data table">
      <div className="data-table-scroll">
        <table className="ui-table data-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} className={column.headerClassName ?? column.className}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="ui-table__empty" aria-live="polite">
                  <span className="data-table-loading"><span className="data-table-spinner" />{loadingMessage}</span>
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="ui-table__empty">{emptyMessage}</td>
              </tr>
            ) : (
              visibleRows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((column) => (
                    <td key={column.key} className={column.className}>{column.render(row)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <footer className="data-table-footer">
        <div className="data-table-summary">
          Showing <strong>{startItem}–{endItem}</strong> of <strong>{data.length}</strong> records
        </div>
        <div className="data-table-controls">
          <label className="data-table-page-size">
            <span>Rows per page</span>
            <select value={pageSize} onChange={(event) => changePageSize(Number(event.target.value))}>
              {pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <div className="data-table-pagination" aria-label="Table pagination">
            <button type="button" onClick={() => setPage(1)} disabled={page <= 1 || loading} aria-label="First page">«</button>
            <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading} aria-label="Previous page">‹</button>
            <span>Page <strong>{page}</strong> of <strong>{totalPages}</strong></span>
            <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages || loading} aria-label="Next page">›</button>
            <button type="button" onClick={() => setPage(totalPages)} disabled={page >= totalPages || loading} aria-label="Last page">»</button>
          </div>
        </div>
      </footer>
    </section>
  );
}
