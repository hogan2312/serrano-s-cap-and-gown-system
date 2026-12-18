SCAG PUSH SIDEBAR UPDATE

This archive contains the complete src/ directory. Extract it into your SCAG project root and allow files to be replaced. It will place files under app/src/... (not src/src/...).

Changes:
- The header is now inside the workspace so it moves with the page as one surface.
- The header uses sticky positioning while the page scrolls.
- When the mobile sidebar opens, the page AND header slide right together.
- The header fades while the drawer is open.
- The existing outside-click scrim and mobile drawer behavior are retained.

After extraction, run: npm run build
