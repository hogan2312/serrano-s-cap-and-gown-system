# SCAG Phase 3.4 — Runtime Query Optimization

## Included change

- Increased the default TanStack Query cache lifetime (`gcTime`) from 5 to 10 minutes so recently visited screens can reuse cached data when navigating back.
- Increased the default query freshness window (`staleTime`) from 30 to 60 seconds. Queries with an explicit `staleTime` keep their existing override.
- Disabled automatic refetch on browser-window focus to avoid bursts of duplicate Supabase reads when users switch tabs and return.
- Kept refetch-on-reconnect enabled so data is refreshed after network connectivity returns.
- Kept retry behavior unchanged.

## Scope and safety

This phase changes client-side query caching behavior only. It does not change database schemas, Supabase policies, authentication, business calculations, or write operations. The Students page still uses its existing explicit 30-second query freshness settings.

## Validation

Run `npm run build`, then test Dashboard, Students, Inventory, Finance, Calendar, and Reports. After changing a record, verify the screen refreshes its data through its existing mutation/refetch logic. If users need immediate refresh after switching back to a tab, use the page's existing refresh action or normal query invalidation.

This archive has not been built in the user's Windows environment; the build output should be checked after applying it.
