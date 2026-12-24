import type { QueryKey } from "@tanstack/react-query";
import { useSupabaseQuery } from "./useSupabaseQuery";
import { queryKeys } from "../lib/query/queryKeys";
import { db, type Row } from "../features/shared/operations.utils";

export function useRows(table: string, select = "*", orderField?: string) {
  const queryKey: QueryKey = queryKeys.tableRows(table, select, orderField);
  const query = useSupabaseQuery<Row[]>(queryKey, async () => {
    const allRows: Row[] = [];
    const pageSize = 1000;
    let offset = 0;
    while (true) {
      let request = db().from(table).select(select).range(offset, offset + pageSize - 1);
      if (orderField) request = request.order(orderField, { ascending: false });
      const { data, error } = await request;
      if (error) throw error;
      const page = (data || []) as Row[];
      allRows.push(...page);
      if (page.length < pageSize) break;
      offset += pageSize;
    }
    return allRows;
  });

  return {
    rows: query.data ?? [],
    loading: query.isPending,
    error: query.error?.message ?? "",
    refresh: () => query.refetch(),
  };
}