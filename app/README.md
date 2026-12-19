# React + Vite Slices 3 & 4 Bundle

## Included Files
- `src/components/AnimatedCounter.tsx`: Reduced-motion-safe KPI counter with `tabular-nums` and clean screen-reader label.
- `src/components/DestructiveConfirmDialog.tsx`: Native `<dialog>` supporting `soft` and `hard` confirmation tiers for Inventory and Finance.
- `src/hooks/useDestructiveAction.ts`: State hook for queueing and executing confirmed mutations.
- `src/components/DataTable.tsx`: Responsive table with sticky first column, `scope="col"`, and `44px` action targets.
- `src/styles/layers.css`: Cascade layer ordering (`reset`, `tokens`, `layout`, `components`, `overrides`) using `overflow-x: clip`.
- `src/audit/slice4Audit.ts`: Dev-only DOM check for 360px overflow, sticky clipping, and touch targets.

## Vite Entry Import Order
Import `./styles/layers.css` in `src/main.tsx` before component/app styles so `@layer` ordering stays predictable.

## Deferred
PWA service worker, manifest, and caching fixes are intentionally excluded from this bundle for the follow-up pass.
