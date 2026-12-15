import { useEffect, useMemo, useState, type ReactNode } from "react";
import { TablePagination } from "./TablePagination";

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
  /** Enables externally controlled pagination for server-paginated datasets. */
  serverPagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
  };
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
  serverPagination,
}: DataTableProps<T>) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const activePage = serverPagination?.page ?? page;
  const activePageSize = serverPagination?.pageSize ?? pageSize;
  const total = serverPagination?.total ?? data.length;
  const totalPages = Math.max(1, Math.ceil(total / activePageSize));
  const visibleRows = useMemo(() => {
    if (serverPagination) return data;
    const start = (page - 1) * pageSize;
    return data.slice(start, start + pageSize);
  }, [data, page, pageSize, serverPagination]);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  const startItem = total === 0 ? 0 : (activePage - 1) * activePageSize + 1;
  const endItem = Math.min(activePage * activePageSize, total);

  function changePageSize(value: number) {
    setPageSize(value);
    setPage(1);
  }

  return (
    <section className="data-table-card" aria-label="Data table" aria-busy={loading}>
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
            {loading && data.length === 0 ? (
              Array.from({ length: 5 }, (_, rowIndex) => (
                <tr key={`loading-${rowIndex}`} className="data-table-skeleton-row" aria-hidden="true">
                  {columns.map((column) => (
                    <td key={column.key}><span className="ui-skeleton ui-skeleton--line" /></td>
                  ))}
                </tr>
              ))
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

      <TablePagination
        total={total}
        page={activePage}
        pageSize={activePageSize}
        onPageChange={serverPagination ? (next) => serverPagination.onPageChange(typeof next === "function" ? next(activePage) : next) : setPage}
        onPageSizeChange={serverPagination ? serverPagination.onPageSizeChange : changePageSize}
        pageSizeOptions={pageSizeOptions}
        loading={loading}
      />
    </section>
  );
}
