# Outstanding SCAG Requests Applied

This update is based on the latest uploaded `SCAG-Source-Fixed.zip` source snapshot.

## Schools
- Clarified the Schools page guidance so staff are directed to the Students workspace to select a school and academic year, manage sections, and access the selected section's student roster, labels, and list capture workflow.
- Preserved the existing school/section/student workflow and database interactions.

## Calendar
- Removed the Monthly Agenda block from the calendar view.
- Kept Events Today, Incoming Events, the three-item Incoming Events preview with View More, the calendar grid, and the separate Events Table.
- Kept the existing current-academic-year school filtering and event-type management.

## Salary Advances
- Replaced the native HTML datalist/text entry with the shared SCAG Select component.
- Employee choices are active employees only, sorted alphabetically, and display employee name plus employee ID.
- Selection stores the employee UUID in `employee_id`; the existing salary advance insert contract is unchanged.

## Global dropdown rule
- The shared `components/ui/Select.tsx` already implements the requested rule: 1–5 enabled options are non-searchable; 6 or more enabled options are searchable.
- Search filtering, keyboard navigation, empty states, and clear-search behavior remain in the shared component.

## Verification
- Source-level edits and references were checked.
- A complete `npm run build` was not run in this isolated source ZIP because it does not include the full project dependency installation.
