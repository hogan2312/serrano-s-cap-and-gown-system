# SCAG Schools Workflow Update

## Navigation
- Schools directory → Open School → school sections → select section → Students / Labels / OCR.
- The school directory no longer shows an Active status indicator.
- Grade level (Kinder, Grade 6, Grade 12) is displayed with the school name.
- Section workspace keeps the selected school-year and section context.

## Section workspace
- Students reuses the existing roster, pagination, search, archive, import, and student editing behavior.
- Labels provides PDF/Word label export and blank label templates.
- OCR opens the existing camera/image capture and review flow.
- Section add/edit/archive/restore actions remain available in the school workspace with confirmation for archive/restore.

## Motion and accessibility
- School and section workspaces use short fade/slide transitions.
- Section cards use subtle hover/press feedback and staggered entrance.
- Motion is disabled under `prefers-reduced-motion`.
- Buttons retain keyboard focus-visible styles and mobile layouts.

## Verification
- Both modified TSX files passed TypeScript's TSX transpile/syntax check.
- A full `npm run build` was not completed in this environment because the available `node_modules` tree is missing required type definition packages. Run the build in the project environment after replacing `src`.
