# SCAG Mobile PWA — Increment 12: Crop & Perspective Straightening

## Implemented in this increment
- [x] Added a per-page **Crop & straighten** editor to the mobile roster capture queue.
- [x] Added four draggable page-corner handles so the user can mark the actual printed page boundary.
- [x] Added client-side perspective correction (projective transform) and crop to a normalized rectangular image.
- [x] OCR now receives the corrected image blob when a page has been edited.
- [x] Preserved multi-page queue ordering, rotation, removal, image quality warnings, and review-before-save behavior.
- [x] Added a responsive full-screen crop dialog with touch pointer support.

## Still not marked complete
- [ ] Test crop/straighten behavior on representative Android and iOS devices and browsers.
- [ ] Validate OCR accuracy against real SCAG roster samples with different paper angles, lighting, and print quality.
- [ ] Add stronger detection/feedback for invalid or self-intersecting corner selections.
- [ ] Confirm database-level idempotency and server-side authorization for batch student imports.
- [ ] Verify student-number schema support before persisting OCR student numbers.
- [ ] Complete Supabase RLS/RPC audit for Finance, HR, payroll, and student import.
- [ ] Complete PWA install, offline cache, session expiry, and update tests on physical devices.

## Verification
- Source ZIP integrity: pending build below.
- TypeScript/Vite build: not yet verified in this increment.
- Device testing: not performed in this environment.

The crop and perspective transform run locally in the browser. No roster image is uploaded by this editor. Existing student review and explicit confirmation remain required before records are inserted.
