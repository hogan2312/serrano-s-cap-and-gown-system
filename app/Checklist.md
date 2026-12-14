# Serrano’s Cap and Gown Management System — Build Checklist

## 1. Foundation

- [x] Create Supabase project
- [x] Configure app connection values
- [x] Apply initial database migration
- [x] Create Super Admin account
- [x] Confirm Super Admin sign-in works
- [x] Set up responsive app shell and navigation
- [x] Add purple visual theme
- [x] Add console, network, and user-facing error handling
- [ ] Configure daily backups (backup script included; Task Scheduler setup and first run still required)
- [x] Document local-backup process
- [ ] Test archive and restore process on a separate staging project

## Shared UI Components

- [x] Create reusable DataTable component
- [x] Implement reusable pagination
- [x] Add configurable page sizes
- [x] Integrate DataTable into User Management
- [x] Integrate DataTable into Activity Logs
- [ ] Apply reusable DataTable to remaining modules

## 2. Users, Roles, and Security 

- [x] Create user management screen
- [x] Create Admin accounts
- [x] Create Staff accounts
- [x] Create Finance Staff accounts
- [x] Assign and update roles
- [x] Add per-user permission overrides
- [x] Add password-reset flow
- [x] Build activity-log screen
- [ ] Verify unauthorized users cannot   access restricted records
- [x] Test account deactivation

## 3. Academic Years and Schools

- [x] Create academic year screen
- [x] Mark one academic year as current
- [x] Copy prior-year records into a new year
- [x] Create school records
- [x] Store school address, contact person, and contact number
- [x] Assign Old or New gown classification per school/year
- [x] Add school sections
- [x] Archive and restore schools, years, and sections

## 4. Students and Labels

- [x] Add students manually
- [x] Store student name, section, and gown size
- [x] Build Excel template for imports
- [x] Build Excel validation and import flow
- [x] Show invalid import rows before saving
- [x] Keep import summary and discard uploaded source file
- [x] Track gown-size history
- [x] Generate student labels with school, section, and gown size
- [x] Search and filter student records

## 5. Inventory

- [ ] Create gown inventory by size and Old/New classification
- [ ] Create cap inventory
- [ ] Record beginning stock
- [ ] Record stock additions
- [ ] Record adjustments and inspection outcomes
- [ ] Show available, rented, and awaiting-inspection quantities
- [ ] Show inventory movement history
- [ ] Add low-stock warnings
- [ ] Finalize the rule for reconciling student-size demand with total school distribution

## 6. Rental Operations

- [ ] Configure the Gown-and-Cap rental package
- [ ] Set school-specific annual rental prices
- [ ] Calculate charges from registered student count
- [ ] Create school rental records
- [ ] Record total sets distributed per school
- [ ] Support multiple return transactions
- [ ] Prevent returns exceeding distributed quantity
- [ ] Show outstanding/unreturned rental quantities
- [ ] Safely update inventory after approved distributions and returns

## 7. Finance

- [ ] Configure payment methods
- [ ] Record full school payments
- [ ] Record installment payments
- [ ] Calculate remaining school balance automatically
- [ ] Show paid, partially paid, and unpaid schools
- [ ] Create expense categories
- [ ] Record business expenses
- [ ] Record manufacturing batches, quantity, and unit cost
- [ ] Link manufacturing cost to an expense
- [ ] Keep refunds and overpayments out of Version 1.0

## 8. Calendar

- [ ] Create default event types: Graduation, Distribution, Fitting, Return
- [ ] Allow custom event types
- [ ] Create main graduation events
- [ ] Link related activities to each graduation event
- [ ] Show school, academic year, schedule, student count, and rental progress
- [ ] Warn about schedule conflicts
- [ ] Warn about insufficient inventory
- [ ] Keep notifications out of Version 1.0

## 9. Dashboard and Reports

- [x] Show available inventory
- [x] Show outstanding rentals
- [x] Show registered schools and students
- [x] Show rental charges, payments, balances, and expenses
- [x] Show upcoming events
- [x] Show recent activity
- [x] Create inventory balance report
- [x] Create distribution, return, and outstanding-rental report
- [x] Create school/student listing report
- [x] Create financial transaction report
- [ ] Add academic-year and school filters to reports (date filters are implemented where applicable)
- [x] Add CSV export

## 10. Offline PWA

- [x] Add installable web app manifest and service worker shell caching
- [ ] Cache authenticated data safely (not cached by design in this update)
- [x] Display offline status clearly
- [ ] Queue approved offline transactions locally (deferred until all writes use a server-side idempotency contract)
- [ ] Add a unique transaction ID to prevent duplicates
- [ ] Synchronize automatically after reconnecting
- [ ] Validate inventory and permissions on the server during sync
- [ ] Show rejected or conflicting offline transactions for review
- [ ] Test online/offline transitions on phone and computer

## 11. Testing and Launch

- [ ] Test all Super Admin functions
- [ ] Test each role and permission boundary
- [ ] Test duplicate, missing, and invalid data cases
- [ ] Test inventory calculation accuracy
- [ ] Test installment-payment balances
- [ ] Test return limits
- [ ] Test Excel imports with valid and invalid files
- [ ] Test mobile, tablet, laptop, and desktop layouts
- [ ] Test normal actions against the under-one-second goal
- [ ] Test backup restoration
- [ ] Test an update deployment
- [ ] Enter sample records for one school and one academic year
- [ ] Compare system totals with manual records
- [ ] Train family users
- [ ] Move from sample data to live business data