SCAG Next Optimization Patch

Included:
- src/app/App.tsx

What changed:
- AppShell is lazy-loaded after authentication is restored.
- Sign-in, forgot-password, reset-password, and setup screens are lazy-loaded.
- A lightweight loading fallback is shown while a screen chunk loads.

No database migration or package installation is required.

Apply:
1. Extract this ZIP into the root of your SCAG project.
2. Allow it to replace src/app/App.tsx.
3. Run:
   npm run build
4. Compare the generated dist/assets file sizes with your previous build.

This is a targeted code-splitting change. It should reduce the initial entry bundle, but the exact build output must be verified locally.
