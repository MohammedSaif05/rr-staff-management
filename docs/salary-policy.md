# Salary Calculation Policy & Engine Design

> **Disclaimer:** QAR currency support does **not** constitute Qatar Labour Law or WPS compliance. All formulas below are configurable company policies executed strictly server-side using `decimal.js`.

## Authoritative Core Formula
```text
daily_rate = basic_monthly_salary / configured_salary_divisor

unpaid_absence_equivalent_days =
    absent_days + unpaid_leave_days + (half_day_count × half_day_absence_weight)

absence_deduction = daily_rate × unpaid_absence_equivalent_days

basic_salary_payable = prorated_basic_salary − absence_deduction

net_salary =
    basic_salary_payable
    + approved_overtime_amount
    + approved_additional_earnings
    − approved_other_deductions
```

## Attendance Treatment
| Attendance Status | Payroll Effect |
|---|---|
| `PRESENT` | No deduction |
| `ABSENT` | `1.00` unpaid absence equivalent day |
| `WEEKLY_OFF` | **Paid** — no deduction |
| `PAID_LEAVE` | No deduction |
| `UNPAID_LEAVE` | `1.00` unpaid absence equivalent day |
| `PUBLIC_HOLIDAY` | No deduction (under `PAID_NO_DEDUCTION`) |
| `HALF_DAY` | Configurable weight (default `0.50` unpaid day) when enabled |
| **Unmarked** (no DB record) | **Blocks payroll finalization** — never auto-converted to `ABSENT` |

## Configurable Divisors
- `FIXED_30`: divides basic monthly salary by `30`
- `ACTUAL_CALENDAR_DAYS`: divides by `28 / 29 / 30 / 31` depending on month
- `SCHEDULED_WORKING_DAYS`: divides by the month's scheduled working days (excluding weekly OFF & public holidays)
- `CUSTOM`: divides by company-configured decimal value (`> 0`)

## Mid-Month Joining / Leaving Proration
- `BY_DIVISOR_DAYS`: `min(basic_monthly_salary, daily_rate × employed_calendar_days)`
- `BY_CALENDAR_DAYS`: `basic_monthly_salary × (employed_calendar_days / calendar_days_in_month)`
- `BY_SCHEDULED_DAYS`: `basic_monthly_salary × (employed_scheduled_days / full_month_scheduled_days)`
- `NONE`: full basic salary before absence deductions

## Decimal Precision & Rounding
- All math uses `decimal.js` (never JavaScript floating-point numbers).
- PostgreSQL stores money as `NUMERIC(12,2)` and rates as `NUMERIC(14,6)`.
- Configurable rounding mode: `HALF_UP`, `HALF_EVEN`, `DOWN`, `UP`.
- Configurable rounding stage: `LINE_ITEM` (rounds each component to 2 decimals) or `FINAL_TOTAL_ONLY` (carries full precision until final net salary).
- Every employee calculation returns a structured `calculationBreakdown` JSON snapshot explaining the exact inputs, formula strings, itemized approved overtime entries, blockers, and warnings.

## Overtime Gate
- Only overtime entries with `status = APPROVED` are added to `overtime_amount`.
- `PENDING` overtime entries trigger a warning and are excluded until approved or rejected.
- Stored rule snapshots ensure future overtime-rate changes never alter past approved entries or locked payroll.

