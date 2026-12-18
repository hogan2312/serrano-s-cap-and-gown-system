SCAG LOGO INSTALLATION

1. Merge the `src/` folder in this package into your project's existing `src/` folder.
   This updates BrandMark.tsx and adds the official emblem assets/styles.
2. Copy `public/favicon.png` into your project's existing `public/` folder.
3. In the ROOT index.html (the one beside package.json), add this inside <head>:

   <link rel="icon" type="image/png" href="/favicon.png" />
   <meta name="theme-color" content="#281542" />
   <title>Serrano’s Cap &amp; Gown Management</title>

4. Restart Vite. If the old browser icon remains, hard-refresh or clear the favicon cache.

Assets:
- src/assets/serranos-emblem.webp: compact emblem used in the sidebar/header brand.
- src/assets/serranos-full-logo.webp: complete logo for larger branding surfaces.
- public/favicon.png: browser tab icon.

The uploaded source archive contained the `src/` tree but not the root index.html or root package.json,
so this patch intentionally does not replace those root files.
