# Complete testcase report plan

**Goal:** Deliver an executed Excel testcase report following the supplied workbook, with identifiable evidence for every result.

**Scope:** Test harness, reports and verification records only. Preserve `.env`, the demo database `skms`, application behavior, and all existing assertions. No Git mutations.

## Steps

- [x] Inspect the supplied module tabs, metadata and twelve-column testcase layout; render the reference.
- [x] Execute PHP tests on SQLite in-memory and MySQL `skms_test`; save JUnit. Execute JS, Pint, lint and build.
- [x] Run identical business-flow assertions at 390/834/1440 by isolating the E2E database between projects, instead of skipping two viewport projects. Save machine-readable results.
- [x] Match PRD requirements and routes to the executed tests. Distinguish HTTP/service/component tests from browser tests and explicitly record remaining limits.
- [x] Build the Excel report with module tabs, numbered steps, positive/negative cases, observed results, summary formulas and exact evidence references.
- [x] Recalculate, reconcile runner totals, scan formula errors, render every output tab, and verify exported XLSX.
- [x] Update handoff/checklist/audit with fresh evidence and deliver the workbook.

**Verification:** `php artisan test --log-junit ...`, `composer test:mysql -- --log-junit ...`, `npm run test:js`, Pint, lint, build and `npm run e2e`. E2E may reset only the resolved project path `database/e2e.sqlite`.
