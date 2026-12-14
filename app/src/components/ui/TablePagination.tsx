import type { Dispatch, SetStateAction } from "react";

type Props = { total: number; page: number; pageSize: number; onPageChange: Dispatch<SetStateAction<number>>; onPageSizeChange?: (size: number) => void; pageSizeOptions?: number[] };
export function TablePagination({ total, page, pageSize, onPageChange, onPageSizeChange, pageSizeOptions = [5, 10, 20, 50] }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = Math.min(page * pageSize, total);
  return <footer className="data-table-footer">
    <div className="data-table-summary">Showing <strong>{start}–{end}</strong> of <strong>{total}</strong> records</div>
    <div className="data-table-controls">
      {onPageSizeChange && <label className="data-table-page-size"><span>Rows per page</span><select value={pageSize} onChange={e => { onPageSizeChange(Number(e.target.value)); onPageChange(1); }}>{pageSizeOptions.map(n => <option key={n} value={n}>{n}</option>)}</select></label>}
      <div className="data-table-pagination" aria-label="Table pagination">
        <button type="button" onClick={() => onPageChange(1)} disabled={page <= 1} aria-label="First page">«</button>
        <button type="button" onClick={() => onPageChange(p => Math.max(1, p - 1))} disabled={page <= 1} aria-label="Previous page">‹</button>
        <span>Page <strong>{page}</strong> of <strong>{pages}</strong></span>
        <button type="button" onClick={() => onPageChange(p => Math.min(pages, p + 1))} disabled={page >= pages} aria-label="Next page">›</button>
        <button type="button" onClick={() => onPageChange(pages)} disabled={page >= pages} aria-label="Last page">»</button>
      </div>
    </div>
  </footer>;
}
