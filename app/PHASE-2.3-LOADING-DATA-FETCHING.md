# SCAG Phase 2.3 — Loading States and Data Fetching

## Shared asynchronous UI
- Added `LoadingState`, `EmptyState`, `ErrorState`, and `AsyncState` in `src/components/ui/AsyncState.tsx`.
- Added shared responsive styles and accessible status/alert semantics.
- Error states support retry actions and a retrying/loading state.

## Query consistency
- Dashboard and Inventory now use the shared `useSupabaseQuery` wrapper.
- Existing query keys, permissions gating, stale time, Supabase error throwing, and cache invalidation behavior are preserved.
- Dashboard now uses shared loading and error UI for its activity panels and query failures.
- Inventory retains its table skeleton while using the shared retryable error state.

## Notes
- This phase is incremental: other modules that still use local `useEffect`/loading state have not been migrated to React Query. They should be migrated one module at a time after reviewing their mutation and permission behavior.
- Query cache defaults remain centralized in `src/lib/query/queryClient.ts`; no global cache timing or retry behavior was changed in this phase.

## Validation
- `npm run build` could not run because the supplied `node_modules/.bin/tsc` is a Windows launcher that calls `node.exe`.
- Direct invocation also failed because the supplied TypeScript installation is missing its Linux platform package (`@typescript/typescript-linux-x64`).
- Run `npm install` in the local Windows project and then `npm run build` to validate with the correct platform dependencies.
