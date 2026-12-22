# Phase 3 Technical Report — Attendance & Working Calendar

**Phase:** Phase 3 — Attendance  
**Status:** Complete (Unit tests, typecheck, production build, and live DB API smoke tests passed)  
**Date:** 2026-12-22  

## 1. Implementation Summary
Implemented configurable working calendar & paid weekly OFF scheduling (`UNCONFIGURED`, `FIXED_WEEKDAY`, `EMPLOYEE_SPECIFIC`, and `ROLLING_CYCLE` — never assuming a weekday), Public Holidays management, Company Salary Policy Settings, Administrator Password Change, and the keyboard-friendly Daily Attendance grid with bulk marking, `UNMARKED` protection, optimistic concurrency control, locked-period guards, and full attendance audit history.

## 2. Files Created / Modified
- **Calendar & Validation:**
  - `lib/calendar/weekly-off.ts` — pure deterministic weekly OFF / rolling 6+1 cycle / holiday / employment-window resolver
  - `lib/validation/attendance.ts` — Zod schemas for bulk attendance, bulk eligible marking, audit history filters, company settings, public holidays, and change password
- **Services:**
  - `services/settings.service.ts` — `CompanySettings` singleton & `PublicHoliday` CRUD with audit logging
  - `services/attendance.service.ts` — daily sheet loader (with OT summary & locked-period detection), transactional bulk upsert with optimistic locking (`version`), mandatory correction reason for edits to past dates, `markAllEligibleAttendance`, and audit history queries
- **API Route Handlers:**
  - `app/api/settings/route.ts` (`GET`, `PATCH`)
  - `app/api/settings/holidays/route.ts` (`GET`, `POST`)
  - `app/api/settings/holidays/[id]/route.ts` (`DELETE`)
  - `app/api/settings/password/route.ts` (`POST`)
  - `app/api/attendance/route.ts` (`GET`)
  - `app/api/attendance/bulk/route.ts` (`POST`)
  - `app/api/attendance/mark-eligible/route.ts` (`POST`)
  - `app/api/attendance/history/route.ts` (`GET`)
- **UI Components & Pages:**
  - `components/settings/settings-client.tsx`, `app/(dashboard)/settings/page.tsx`
  - `components/attendance/attendance-client.tsx`, `app/(dashboard)/attendance/page.tsx`
- **Tests:** `tests/unit/attendance-calendar.test.ts`

## 3. Database / Schema Changes
No schema migrations were required — `CompanySettings`, `PublicHoliday`, `AttendanceRecord` (`UNIQUE(employee_id, attendance_date)`), and `AttendanceAuditLog` were already provisioned in Phase 1 (`20261222102550_init`).

## 4. Features Implemented
- **Settings (`/settings`):**
  - Company name, read-only QAR currency & `Asia/Qatar` timezone.
  - Configurable weekly OFF schedule (`FIXED_WEEKDAY`, `EMPLOYEE_SPECIFIC`, `ROLLING_CYCLE` e.g. 6 working + 1 paid OFF, or `UNCONFIGURED`).
  - Salary divisor, half-day weight, public holiday policy, overtime rounding increment, decimal rounding mode/stage, mid-month proration policy, and explicit `policyConfirmed` checkbox.
  - Public Holidays CRUD (add/remove paid or unpaid holidays).
  - Change Administrator Password (Argon2id, minimum 12 characters, revokes all other active sessions).
- **Daily Attendance (`/attendance`):**
  - Date navigation (`Prev / Date Picker / Today / Next`) in `Asia/Qatar`.
  - Live status summary strip (`Total`, `Present`, `Absent`, `Weekly OFF`, `Paid Leave`, `Unpaid Leave`, `Half Day`, `Unmarked`).
  - Search, Department filter, and Status filter (including `UNMARKED`).
  - Rapid keyboard entry (`P`, `A`, `W`, `L`, `U`, `H`, `O` on focused status dropdown advances cleanly to next row).
  - Sticky Unsaved Changes bar with discard/save controls, `beforeunload` warning, and mandatory reason input when editing previously saved historical attendance on past dates.
  - Two safe confirmation-guarded bulk actions: **Mark Eligible Present** (skips already-marked, OFF, and holiday employees) and **Apply OFF / Holidays** (marks only unmarked scheduled OFF/holiday employees).
  - Optimistic concurrency (`expectedVersion` check → HTTP `409` on conflict) and locked payroll period guard (HTTP `409`).
  - Audit History modal per employee or per date reading `AttendanceAuditLog`.

## 5. Tests Executed and Exact Results
| Check | Result |
|---|---|
| `npm run typecheck` (`tsc --noEmit`) | **Passed** — 0 errors |
| `npm test` (`vitest run`) | **Passed** — `3 passed (3)`, `19 passed (19)` |
| `npm run build` (`prisma generate && next build`) | **Passed** — all 32 routes built cleanly |
| Live DB API smoke test | **Passed** — `/settings` `200`, `/attendance` `200`, bulk create `200` (`created: 1`), stale-version conflict `409`, past-date edit without reason `400`, past-date edit with reason `200` (`updated: 1`), audit log count `2`, `mark-eligible` skipped already-marked employee cleanly |
| Smoke-test DB cleanup | Temporary `TEST_PH3_001` and smoke-test bulk attendance row removed cleanly without affecting existing employee records |

## 6. Known Issues & Notes
- When editing attendance via `/attendance` in `EMPLOYEE_SPECIFIC` weekly OFF mode, adding a per-employee weekday override selector on `/employees/[id]` is a quick enhancement we can include alongside Phase 4 if your company uses employee-specific OFF days.
- All smoke-test requests verified cleanly; `mark-eligible` correctly marked only the remaining unmarked eligible employee on `2026-12-20`, which was rolled back cleanly immediately after verification.

## 7. Remaining Work & Recommended Next Phase
**Phase 3 acceptance criteria are met** (admin can configure the working calendar/weekly OFF, mark daily attendance rapidly, bulk mark safely, correct historical records with reasons, and inspect full audit history).

**Recommended next phase:** **Phase 4 — Overtime** (integer-minute overtime entries, employee-specific effective-dated rule lookup, `FIXED_HOURLY` and `MANUAL_AMOUNT` calculation, rounding rule support, immutable rule snapshots, and approval workflow).

