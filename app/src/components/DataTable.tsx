import type { ReactNode } from 'react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  caption: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  renderActions?: (row: T) => ReactNode;
  emptyMessage?: string;
}

export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowKey,
  renderActions,
  emptyMessage = 'No records found.',
}: DataTableProps<T>) {
  return (
    <div className="data-table-wrapper" role="region" aria-label={caption} tabIndex={0}>
      <table className="data-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                style={{ textAlign: col.align ?? 'left' }}
              >
                {col.header}
              </th>
            ))}
            {renderActions && (
              <th scope="col" style={{ textAlign: 'right' }}>
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length + (renderActions ? 1 : 0)}
                className="data-table__empty"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={getRowKey(row)}>
                {columns.map((col, idx) => (
                  <td
                    key={col.key}
                    data-label={col.header}
                    style={{ textAlign: col.align ?? 'left' }}
                    className={idx === 0 ? 'data-table__sticky-col' : undefined}
                  >
                    {col.render(row)}
                  </td>
                ))}
                {renderActions && (
                  <td data-label="Actions" className="data-table__actions">
                    {renderActions(row)}
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
