import { QueryCache, QueryClient, MutationCache } from "@tanstack/react-query";

/** Shared server-state cache for the entire application. */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      console.error("[SCAG] Data query failed", { queryKey: query.queryKey, error });
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => console.error("[SCAG] Data update failed", error),
  }),
  defaultOptions: {
    queries: {
      // Keep recently viewed screens warm while avoiding frequent duplicate reads.
      // Individual queries can override staleTime when they need fresher data.
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      retry: 1,
      // Reconnecting still refreshes data, but simply switching back to the tab
      // does not trigger a burst of Supabase requests across active queries.
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      placeholderData: (previousData: unknown) => previousData,
    },
    mutations: { retry: 0 },
  },
});
