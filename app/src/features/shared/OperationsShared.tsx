import { Children, isValidElement, useEffect, useMemo, useState } from "react";
import type { ReactNode, InputHTMLAttributes, SelectHTMLAttributes } from "react";
import { Select as CustomSelect } from "../../components/ui/Select";
import { TablePagination } from "../../components/ui/TablePagination";
export { db, money, dateText, loadSchoolYearOptions } from "./operations.utils";
export type { Row, SchoolYearOption } from "./operations.utils";
export { useRows } from "../../hooks/useTableRows";
export { useCurrentUser } from "../../hooks/useCurrentUser";

export function PageHead({ title, subtitle, action }: {title:string;subtitle:string;action?:ReactNode}) { return <header className="ui-page-header"><div className="ui-page-header__copy"><p className="eyebrow">SCAG MANAGEMENT</p><h1>{title}</h1><p className="muted">{subtitle}</p></div>{action ? <div className="ui-page-header__actions">{action}</div> : null}</header>; }
export function Field({label,children}:{label:string;children:ReactNode}) { return <label className="ui-form-field"><span>{label}</span>{children}</label>; }
export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) { return <input className="ui-input" {...props}/>; }
export function SelectInput({children,...props}:SelectHTMLAttributes<HTMLSelectElement>) { return <CustomSelect className="ui-select" {...props}>{children}</CustomSelect>; }
export function Table({headers,children,pageSize: initialPageSize=10,renderMobile}:{headers:string[];children:ReactNode;pageSize?:number;renderMobile?:(rowIndex:number)=>ReactNode}) {
  const [page,setPage] = useState(1);
  const [pageSize,setPageSize] = useState(initialPageSize);
  const rows = useMemo(() => Children.toArray(children), [children]);
  const totalPages = Math.max(1,Math.ceil(rows.length/pageSize));
  useEffect(() => { setPage(current => Math.min(current,totalPages)); },[totalPages]);
  const visibleRows = rows.slice((page-1)*pageSize,page*pageSize);
  return <section className="ops-table-section">
    <div className="ops-table-wrap" role="region" aria-label="Data table" tabIndex={0}>
      <table className="ops-table"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.length ? visibleRows : <tr><td colSpan={headers.length} className="ops-no-records">No records found.</td></tr>}</tbody>
      </table>
    </div>
    <div className="ops-table-mobile-cards" aria-label="Records">
      {rows.length ? visibleRows.map((row, index) => {
        if (renderMobile) return renderMobile((page-1)*pageSize+index);
        const cells = isValidElement(row) ? Children.toArray((row.props as { children?: ReactNode }).children) : [];
        return <article className="ops-table-mobile-card" key={isValidElement(row) ? String(row.key ?? index) : index}>
          {headers.map((header, cellIndex) => {
            const cell = cells[cellIndex];
            // Table rows are supplied as <tr><td>...</td></tr>. The mobile card
            // must render the cell's contents, not the <td> element itself,
            // because a table cell cannot legally be nested inside a <div>.
            const content = isValidElement(cell) && cell.type === "td"
              ? (cell.props as { children?: ReactNode }).children
              : cell;
            return <div className={`ops-table-mobile-field${cellIndex === headers.length - 1 ? " ops-table-mobile-field--actions" : ""}`} key={`${header}-${cellIndex}`}>
              <span className="ops-table-mobile-label">{header}</span>
              <div className="ops-table-mobile-value">{content ?? "—"}</div>
            </div>;
          })}
        </article>;
      }) : <div className="ops-table-mobile-empty">No records found.</div>}
    </div>
    <TablePagination total={rows.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size)=>{setPageSize(size);setPage(1);}} />
  </section>;
}
export function Notice({children}:{children:ReactNode}) { return <p className="ops-notice">{children}</p>; }


