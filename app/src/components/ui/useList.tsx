import { useState, type ReactNode } from "react";
import { TablePagination } from "./TablePagination";

export function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <input type="search" className="list-search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={`${label}…`} aria-label={label} />;
}

type Options<T> = {
  /** The text a row is matched against. Omit for lists that already have their own search. */
  text?: (row: T) => unknown[];
  searchLabel?: string;
  /** Changing this (for example an outside filter) goes back to the first page. */
  resetKey?: string;
};

/** Search and pagination for a list held in memory. */
export function useList<T>(rows: T[], { text, searchLabel = "Search", resetKey = "" }: Options<T> = {}) {
  const [query, setQuery] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const key = `${query}|${resetKey}`;
  const [state, setState] = useState({ key, page: 1 });

  const needle = query.trim().toLocaleLowerCase();
  const found = needle && text ? rows.filter((row) => text(row).join(" ").toLocaleLowerCase().includes(needle)) : rows;
  const page = Math.min(state.key === key ? state.page : 1, Math.max(1, Math.ceil(found.length / pageSize)));

  const search: ReactNode = text ? <SearchField value={query} onChange={setQuery} label={searchLabel} /> : null;
  const pager: ReactNode = found.length > 0
    ? <TablePagination total={found.length} page={page} pageSize={pageSize} onPageSizeChange={setPageSize}
        onPageChange={(next) => setState({ key, page: typeof next === "function" ? next(page) : next })} />
    : null;

  return { query, total: found.length, found, rows: found.slice((page - 1) * pageSize, page * pageSize), search, pager };
}
