# SCAG School Form Wizard Update

## Changes
- Expanded the school form from two steps to three:
  1. School information: school name, address/location, graduation level.
  2. Contact details: contact person, contact number.
  3. Gown and pricing: gown classification, gown color, rental price.
- New school creation requires the current step's fields to be completed before continuing.
- The edit form allows users to select any step from the progress indicator and view/edit its fields without being blocked by required-field checks on other steps.
- Existing save logic, Supabase queries, and database contracts are unchanged.

## Validation
- Source-level inspection completed.
- Production build attempted but could not run successfully because dependencies/types are unavailable in the provided environment (`react`, Supabase, Vite, and related packages could not be resolved).
- Run `npm install` (if needed) and `npm run build` in the local project before deployment.
