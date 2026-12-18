SCAG Student Labels Layout Update

Updated file:
- src/features/students/StudentsPage.tsx

Label layout changes:
1. PDF labels use landscape long bond paper (13 x 8.5 inches).
2. Each page contains exactly 4 columns x 5 rows (20 label cells).
3. More than 20 students continue onto additional pages, with numbering continuing across pages.
4. Removed top and bottom cell padding; only horizontal inset remains in the Word-compatible HTML layout.
5. Brand, school, and section remain centered.
6. Student number and name are left-aligned.
7. GOWN SIZE and its numeric value appear together on one line, left-aligned.
8. Increased typography sizes for easier reading.

Apply by merging the included src folder into the existing SCAG app. Keep existing package files and configuration unchanged. Run `npm run build` locally before deployment.
