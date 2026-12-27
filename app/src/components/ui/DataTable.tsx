import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { TablePagination } from "./TablePagination";
import { Skeleton } from "./Skeleton";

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
  /** Column keys shown in the compact mobile record summary. Remaining columns are tucked into a disclosure panel. */
  mobileSummaryKeys?: string[];
  /** Keep the full table on narrow screens for modules where tabular comparison matters. */
  mobilePresentation?: "cards" | "table";
  /** Replaces the default mobile card with a purpose-built one. */
  renderMobileRow?: (row: T) => ReactNode;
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
  mobileSummaryKeys,
  mobilePresentation = "cards",
  renderMobileRow,
}: DataTableProps<T>) {
  const instanceId = useId();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [expandedRows, setExpandedRows] = useState<Set<string | number>>(() => new Set());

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

  const summaryColumns = mobileSummaryKeys?.length
    ? columns.filter((column) => mobileSummaryKeys.includes(column.key))
    : columns;
  const detailColumns = columns.filter((column) => !summaryColumns.some((summary) => summary.key === column.key));

  function changePageSize(value: number) {
    setPageSize(value);
    setPage(1);
  }

  return (
    <section className={`data-table-card${mobilePresentation === "table" ? " data-table-card--mobile-table" : ""}`} aria-label="Data table" aria-busy={loading}>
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
                    <td key={column.key} className={column.className} data-label={column.header}>{column.render(row)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {mobilePresentation !== "table" && <div className="data-table-mobile-list" aria-label="Records">
        {loading && data.length === 0 ? (
          <div className="data-table-mobile-skeleton" role="status" aria-label="Loading records">
            {Array.from({ length: 5 }, (_, index) => <article className="data-table-mobile-card" key={index}><Skeleton width="48%" height={16}/><Skeleton width="82%" height={12}/><Skeleton width="65%" height={12}/><Skeleton width="100%" height={34}/></article>)}
          </div>
        ) : data.length === 0 ? (
          <div className="data-table-mobile-state">{emptyMessage}</div>
        ) : visibleRows.map((row, rowIndex) => {
          const key = rowKey(row);
          const detailsId = `${instanceId}-details-${rowIndex}`;
          const expanded = expandedRows.has(key);
          if (renderMobileRow) return <div key={key}>{renderMobileRow(row)}</div>;
          return (
            <article className="data-table-mobile-card" key={key}>
              <div className="data-table-mobile-card__summary">
                {summaryColumns.map((column) => (
                  <div className={`data-table-mobile-field data-table-mobile-field--${column.key}`} key={column.key}>
                    <span className="data-table-mobile-field__label">{column.header}</span>
                    <div className="data-table-mobile-field__value">{column.render(row)}</div>
                  </div>
                ))}
              </div>
              {detailColumns.length > 0 && (
                <>
                  <button type="button" className="data-table-mobile-more" aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpandedRows((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; })}>
                    {expanded ? "Hide details" : "More details"}<span aria-hidden="true">{expanded ? "−" : "+"}</span>
                  </button>
                  <div className="data-table-mobile-details" id={detailsId} hidden={!expanded}>{detailColumns.map((column) => <div className={`data-table-mobile-field data-table-mobile-field--${column.key}`} key={column.key}><span className="data-table-mobile-field__label">{column.header}</span><div className="data-table-mobile-field__value">{column.render(row)}</div></div>)}</div>
                </>
              )}
            </article>
          );
        })}
      </div>}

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
