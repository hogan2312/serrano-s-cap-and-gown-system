import type { Dispatch, SetStateAction } from "react";

type Props = {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: Dispatch<SetStateAction<number>>;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  loading?: boolean;
};

/** Shared pagination control used by all paginated tables. */
export function TablePagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 20, 50],
  loading = false,
}: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), pages);
  const start = total ? (safePage - 1) * pageSize + 1 : 0;
  const end = Math.min(safePage * pageSize, total);

  return (
    <footer className="data-table-footer" aria-busy={loading}>
      <div className="data-table-summary" aria-live="polite">
        Showing <strong>{start}–{end}</strong> of <strong>{total}</strong> records
        
      </div>
      <div className="data-table-controls">
        {onPageSizeChange ? (
          <label className="data-table-page-size">
            <span>Rows per page</span>
            <select
              value={pageSize}
              disabled={loading}
              onChange={(event) => {
                onPageSizeChange(Number(event.target.value));
                onPageChange(1);
              }}
            >
              {pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        ) : null}
        <div className="data-table-pagination" aria-label="Table pagination">
          <button type="button" onClick={() => onPageChange(1)} disabled={safePage <= 1 || loading} aria-label="First page" className="pagination-edge">«</button>
          <button type="button" onClick={() => onPageChange((current) => Math.max(1, current - 1))} disabled={safePage <= 1 || loading} aria-label="Previous page">‹</button>
          <span className="pagination-page-label"><span className="pagination-desktop-label">Page </span><strong>{safePage}</strong><span className="pagination-desktop-label"> of </span><span className="pagination-mobile-label"> / {pages}</span><strong className="pagination-desktop-label">{pages}</strong></span>
          <button type="button" onClick={() => onPageChange((current) => Math.min(pages, current + 1))} disabled={safePage >= pages || loading} aria-label="Next page">›</button>
          <button type="button" onClick={() => onPageChange(pages)} disabled={safePage >= pages || loading} aria-label="Last page" className="pagination-edge">»</button>
        </div>
      </div>
    </footer>
  );
}
