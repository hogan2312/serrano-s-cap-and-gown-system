# SCAG Phase 2.2 — Standardized Forms and Modals

## Shared component improvements
- `FormField` now generates stable hint/error IDs and automatically connects supported input/select controls using `aria-describedby` and `aria-invalid`.
- Required markers remain consistent; validation errors are announced with `role="alert"` and receive a shared error style.
- `Modal` now supports `closeOnBackdrop` and `preventClose` so forms can prevent accidental dismissal while saving.
- `ConfirmDialog` uses a unique message ID, prevents dismissal while an action is processing, and uses the shared Button loading state.
- Added `FormActions` as a reusable, responsive action-row component for form and modal actions.
- Added consistent error, focus-visible, action-row, and mobile styles.

## Usage

```tsx
<FormField label="Email address" htmlFor="account-email" required error={emailError}>
  <Input id="account-email" type="email" value={email} onChange={handleEmailChange} />
</FormField>

<FormActions>
  <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
  <Button type="submit" loading={saving} loadingText="Saving...">Save changes</Button>
</FormActions>

<Modal
  open={open}
  title="Edit record"
  onClose={onClose}
  preventClose={saving}
  closeOnBackdrop={!saving}
>
  {/* form content */}
</Modal>
```

## Compatibility
Existing `FormField`, `Modal`, `ConfirmDialog`, `Input`, `Select`, and `Button` call sites remain compatible. `FormActions` is additive and can be adopted incrementally.

## Validation
The production build was attempted, but this runtime's `node_modules/.bin/tsc` is a Windows launcher that invokes `node.exe`, which is unavailable in this Linux environment. Run `npm install` and `npm run build` in the Windows project directory to validate with the project's native dependencies.
