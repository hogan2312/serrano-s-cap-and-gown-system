import { useQuery, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";

/** Standardized query wrapper. Query functions should throw on Supabase errors. */
export function useSupabaseQuery<TData>(
  queryKey: QueryKey,
  queryFn: () => Promise<TData>,
  options: Omit<UseQueryOptions<TData, Error, TData, QueryKey>, "queryKey" | "queryFn"> = {},
) {
  return useQuery({ queryKey, queryFn, ...options });
}
