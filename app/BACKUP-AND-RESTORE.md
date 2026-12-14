# SCAG Database Backup and Restore

## Daily backup

1. Install the Supabase CLI and verify `supabase --version`.
2. From the SCAG project root, verify the project is linked with `supabase status` / `supabase projects list` as appropriate for your CLI version. Do not put database passwords or service-role keys in this script.
3. Run a manual test first:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\backup-supabase.ps1
   ```

4. Confirm the generated ZIP contains `schema.sql`, `data.sql`, and `roles.sql` and store a copy on a separate drive or secure cloud location.
5. In Windows Task Scheduler, create a daily task (for example, 11:30 PM):
   - Program: `powershell.exe`
   - Arguments: `-NoProfile -ExecutionPolicy Bypass -File "C:\FULL\PATH\TO\SCAG\scripts\backup-supabase.ps1"`
   - Start in: the SCAG project root.
   - Configure the task to run whether the user is logged on or not only if the Supabase CLI credentials are available to that Windows account.
6. Also run the script before major schema changes or deployments.

The script retains the latest 30 days of local backup folders and ZIP archives by default. Adjust `-KeepDays` when running it if needed. Backups contain sensitive records; restrict folder permissions and do not commit them to Git.

## Restore procedure (staging first)

A restore is destructive if run against a database that already contains data. Do not restore directly to production as a first test.

1. Create or select a separate Supabase staging project.
2. Download and extract the chosen backup ZIP into a private folder.
3. Review `BACKUP-INFO.txt` and confirm the target project is staging.
4. Use the PostgreSQL tools and connection details for that staging project to apply role definitions, schema, and data in the order required by the dump. The exact command and ordering depend on the PostgreSQL/Supabase CLI versions and extensions in the target project; validate the dump and dependencies before running it.
5. Run application smoke tests against staging: sign-in, role permissions, schools/years, students, inventory, rentals, payments, expenses, calendar, and reports.
6. Only after a verified staging restore should an authorized administrator plan a production recovery window.

This backup workflow is a local scheduled export, not a Supabase point-in-time recovery service. It does not back up Storage object bytes or Auth users unless those are separately exported. Keep a separate secure export/backup plan for any Storage or Auth data that SCAG begins using.
