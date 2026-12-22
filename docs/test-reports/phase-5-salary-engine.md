# Phase 5 Technical Report — Salary Calculation Engine

**Phase:** Phase 5 — Salary Calculation Engine  
**Status:** Complete (All 20 salary calculation tests, 45 total unit tests, typecheck, and production build passed)  
**Date:** 2026-12-22  

## 1. Implementation Summary
Implemented the dedicated, pure, side-effect-free server-side salary calculation engine in `services/payroll-calculation.service.ts` using `decimal.js` (`NUMERIC`/`Decimal` precision, zero floating-point arithmetic, zero hardcoded divisor or payroll rules). The engine produces exact auditable totals alongside a structured `calculationBreakdown` JSON snapshot explaining every input, formula step, approved overtime item, unmarked date, blocker, and warning.

## 2. Files Created / Modified
- `services/payroll-calculation.service.ts` — pure calculation engine, calendar enumeration helpers, month bound helper, blocker/warning validation, and formula-breakdown builder
- `docs/salary-policy.md` — documented salary policy, attendance treatment matrix, divisor options, proration modes, rounding policy, and overtime gate
- `tests/unit/salary-calculation.test.ts` — 20 mandatory salary calculation tests covering `instruction.md` Section 23

## 3. Database / Schema Changes
No schema migrations required — `PayrollPeriod` and `PayrollItem` snapshot fields were already provisioned in Phase 1 (`20261222102550_init`).

## 4. Capabilities Implemented
- **Configurable Divisors:** `FIXED_30`, `ACTUAL_CALENDAR_DAYS`, `SCHEDULED_WORKING_DAYS`, and `CUSTOM` (never hardcoded).
- **Attendance Treatment:**
  - `PRESENT`, `WEEKLY_OFF` (paid), `PAID_LEAVE`, and `PUBLIC_HOLIDAY` → zero deduction.
  - `ABSENT` and `UNPAID_LEAVE` → `1.00` unpaid absence equivalent day each.
  - `HALF_DAY` → configurable weight (`halfDayAbsenceWeight`, default `0.50`) when enabled; blocker if recorded while disabled.
  - **Unmarked** → **never auto-converted to Absent**; emits `UNMARKED_ATTENDANCE` blocker with the exact list of missing dates.
- **Overtime Gate:** Only `APPROVED` overtime entries enter payroll; `PENDING` entries emit warnings and are excluded; invalid entries emit blockers.
- **Mid-Month Proration:** Supports `BY_DIVISOR_DAYS`, `BY_CALENDAR_DAYS`, `BY_SCHEDULED_DAYS`, and `NONE`.
- **Precision & Transparency:** Full `Decimal` arithmetic, configurable rounding mode (`HALF_UP`, `HALF_EVEN`, `DOWN`, `UP`) and stage (`LINE_ITEM`, `FINAL_TOTAL_ONLY`), and step-by-step `calculationBreakdown.steps[]` ready for the **"How was this salary calculated?"** UI and PDF payslips.

## 5. Tests Executed and Exact Results
| Check | Result |
|---|---|
| `npm run typecheck` (`tsc --noEmit`) | **Passed** — 0 errors |
| `npm test` (`vitest run`) | **Passed** — `5 passed (5)`, **`45 passed (45)`** (`salary-calculation.test.ts`: 20/20 in `11ms`) |
| `npm run build` (`prisma generate && next build`) | **Passed** — all 37 routes compiled and built cleanly |

## 6. Known Issues & Notes
- When multiple salary history records overlap a single month (mid-month salary raise), the engine emits a `MULTIPLE_SALARY_RATES` warning and uses the latest effective record for review; split-period proration can be added if the company requires mid-month raise splitting.
- Note on unconfirmed policy items: Defaults remain configurable in `/settings` and must be reviewed and confirmed by the company owner before locking real payroll.

## 7. Remaining Work & Recommended Next Phase
**Phase 5 acceptance criteria are met** (all 20 salary calculation engine tests pass with exact Decimal precision).

**Recommended next phase:** **Phase 6 — Payroll, Payslips & Reports** (monthly payroll period generation, preview & validation gates, transactional approve/lock/reopen audit workflow, **"How was this salary calculated?"** breakdown drawer, PDF payslip generation + bulk ZIP export, and formula-injection-safe CSV/XLSX/PDF reports).

