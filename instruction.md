# Company Attendance & Salary Management System
## Complete Software Development Specification

**Version:** 2.1  
**Application type:** Desktop-first web application  
**Framework:** Next.js App Router + TypeScript  
**Database:** Existing Prisma Postgres  
**ORM:** Prisma ORM  
**Currency:** Qatari Riyal (QAR)  
**Timezone:** Asia/Qatar  
**Primary user:** Company Administrator  
**Expected workforce:** 100–500 employees

---

# 1. Project Overview

Build a straightforward, reliable employee attendance and monthly salary management application.

The application is not intended to be a full HRMS. Its core responsibilities are:

1. Import and manage employees.
2. Store each employee's basic monthly salary.
3. Allow the administrator to manually mark attendance every day.
4. Allow the administrator to record and approve overtime.
5. Automatically calculate monthly salary using configurable company policies.
6. Explain every salary calculation.
7. Generate individual payslips and consolidated payroll reports.

## Main workflow

1. Admin logs in.
2. Admin imports employees using CSV/XLSX or adds them manually.
3. Admin assigns each employee a basic monthly salary.
4. Admin configures overtime rules for each employee.
5. Admin configures the company's working calendar and salary policy.
6. Admin manually marks daily attendance.
7. Admin enters overtime where applicable.
8. At month-end, the admin generates a payroll preview.
9. The application validates attendance and overtime records.
10. Admin reviews the calculations, approves payroll and locks the period.
11. Admin downloads payslips and payroll reports.

**Core principle: the admin enters employee details, attendance and overtime. The application calculates the salary.**

# 2. Business Requirements and Decisions

## Currently understood requirements

- The company operates in Qatar.
- Payroll is displayed in QAR.
- The application is desktop-first and accessed through a browser.
- The administrator manually marks attendance.
- Employees can have different basic monthly salaries.
- Employees can have different overtime rates.
- The current schedule is described as six working days followed by one paid weekly OFF day.
- Weekly OFF days must not be treated as absences or deducted from salary.
- The application must support at least 100 employees, with a target of 100–500.
- The application must run locally during development.
- The database is the user's existing Prisma Postgres database.
- Free-tier hosting may be used if its current limits are suitable.

## Business rules that must be confirmed before implementation

Do not guess or hardcode these rules:

1. Salary divisor: fixed 30 days, actual calendar days, scheduled working days, or another company-defined divisor?
2. Absence deduction: what exact formula does the company use?
3. Weekly OFF: fixed weekday for everyone, employee-specific weekday, or rolling six-working-days/one-OFF cycle?
4. Paid leave: which leave types are paid?
5. Unpaid leave: how is it deducted?
6. Public holidays: how are they treated?
7. Half-days: are they used, and how are they calculated?
8. Overtime: what are the rates for normal days, weekly OFF days and public holidays?
9. Overtime calculation: fixed hourly amount, salary-derived hourly amount multiplied by a factor, fixed shift amount, or manually entered amount?
10. Overtime rounding: nearest minute, 15 minutes, 30 minutes, or another rule?
11. Mid-month joining or leaving: what is the prorating policy?
12. Payroll approval: is one administrator sufficient?
13. Are additional allowances, bonuses, advances or deductions required in the first release?

QAR currency support does not itself establish Qatar Labour Law or WPS compliance. Do not claim legal or WPS compliance without separate legal/product requirements and verified implementation.

# 3. Technology Stack

| Layer | Technology |
|---|---|
| Framework | Next.js App Router |
| Language | TypeScript, strict mode |
| UI styling | Tailwind CSS |
| Components | shadcn/ui |
| Database | Existing Prisma Postgres |
| ORM | Prisma ORM, version selected after checking current compatibility |
| Validation | Zod |
| Forms | React Hook Form |
| Tables | TanStack Table |
| Unit/integration tests | Vitest |
| Browser E2E tests | Playwright |
| Package manager | npm |

Keep the architecture simple. A Next.js application with server-side services, server actions and/or route handlers is sufficient. Do not introduce microservices, Redis or a separate backend unless a documented requirement justifies it.

Official documentation to consult before implementation:

- https://www.prisma.io/docs/postgres
- https://www.prisma.io/docs/orm
- https://www.prisma.io/docs/guides/frameworks/nextjs
- https://nextjs.org/docs

The agent must verify current documentation rather than copy configuration for an incompatible Prisma major version.

# 4. Database and Environment Configuration

## Existing database

Use the user's existing Prisma Postgres project. Do not provision another database and do not install local PostgreSQL as a requirement.

The database credential previously pasted into chat must be treated as compromised. Before development:

1. Rotate/revoke that credential in Prisma Console.
2. Generate fresh connection strings.
3. Store them only in local environment variables and the deployment provider's encrypted environment settings.
4. Never commit them to Git.
5. Never expose them to browser code, client components or public environment variables.
6. Never print credentials in logs, screenshots, reports or error messages.

Do not reproduce the old credential anywhere in the project.

## Connection strategy

Use the exact connection strings generated by Prisma Console. Where the current Prisma Postgres setup provides pooled and direct URLs:

- `DATABASE_URL`: pooled connection for normal application runtime.
- `DIRECT_URL`: direct connection for migrations or administrative operations where required by the selected Prisma version.

Do not manually construct hostnames, tokens or connection strings. Confirm the required Prisma configuration from current official documentation.

## `.env.example`

```env
DATABASE_URL="YOUR_NEW_POOLED_CONNECTION_STRING"
DIRECT_URL="YOUR_NEW_DIRECT_CONNECTION_STRING"
AUTH_SECRET="GENERATE_A_LONG_RANDOM_SECRET"
APP_URL="http://localhost:3000"
COMPANY_TIMEZONE="Asia/Qatar"
DEFAULT_CURRENCY="QAR"
```

The example file must contain placeholders only. Add `.env`, `.env.local` and other secret-bearing files to `.gitignore`. Never use `NEXT_PUBLIC_` for database or authentication secrets.

## Local development

The app should run at `http://localhost:3000` while connecting to hosted Prisma Postgres.

Expected setup commands, adjusted to the selected Prisma version:

```bash
npm install
npx prisma generate
npx prisma migrate dev
npm run dev
```

Create a Prisma Client singleton to avoid unnecessary client instances during development and runtime.

# 5. Hosting and Free-Tier Constraints

Develop and test locally first. Deployment can later use Vercel, Netlify if the selected Next.js runtime and database driver are supported, or another compatible provider.

Do not promise unlimited free usage. Before selecting a provider, document its current:

- Database storage and compute limits.
- Connection limits.
- Request/function execution limits.
- Bandwidth limits.
- Backup and restore capabilities.
- Data retention policy.
- Build/deployment limits.
- Restrictions relevant to commercial use.

The app must be deployable without architectural changes. Use encrypted environment variables and HTTPS in production.

# 6. Authentication and Authorization

The initial release has one role: `ADMIN`.

There is no public registration. Create the initial administrator through a secure setup flow or seed command. Do not hardcode production usernames or passwords.

Requirements:

- Secure password hashing using Argon2id or a properly configured bcrypt implementation.
- Server-managed sessions.
- HTTP-only cookies.
- Secure and appropriate SameSite cookie settings.
- Session expiry and logout.
- Login rate limiting.
- Server-side authorization checks on every protected operation.
- No plaintext passwords.
- No custom cryptography.
- No trust in role or permission values supplied by the browser.

Admin can manage employees, salaries, attendance, overtime, payroll, reports and settings.

# 7. Application Navigation

Main navigation:

1. Dashboard
2. Employees
3. Attendance
4. Overtime
5. Payroll
6. Reports
7. Settings

Keep the product focused. Do not add unrelated HRMS features without approval.

# 8. Dashboard

Show real database-backed figures:

- Total active employees.
- Present employees today.
- Absent employees today.
- Weekly OFF employees today.
- Unmarked attendance count.
- Overtime hours this month.
- Estimated payroll for the selected/current month.
- Payroll period status.

Quick actions:

- Add Employee
- Import Employees
- Mark Attendance
- Add Overtime
- View Payroll

Do not use fake metrics in production. Provide loading, error and empty states.

# 9. Employee Management

## Employee fields

Required:

- Employee ID/code, unique.
- Full name.
- Joining date.
- Basic monthly salary, with effective date.
- Employment status.

Optional:

- Phone.
- Email.
- Department.
- Designation.
- Notes.

Do not collect QID, passport, bank details or other sensitive information unless the company explicitly requires it and the security/privacy requirements are defined.

## Features

- Add, edit and view employees.
- Search, sort, filter and paginate.
- Activate/deactivate employees.
- View salary history.
- Configure overtime rules.
- Import and export employee data.

Do not permanently delete employees with attendance or payroll history. Use inactive/terminated status and preserve historical records.

## Salary history

Salary changes must be effective-dated. A new salary must not alter previously locked payroll.

Suggested fields:

- Employee.
- Basic monthly salary.
- Currency.
- Effective from.
- Effective to.
- Created by.
- Created timestamp.

Prevent overlapping effective salary periods for an employee.

# 10. Bulk Employee Import

Support CSV and XLSX, with a downloadable template.

Suggested columns:

```text
employee_code
full_name
joining_date
basic_monthly_salary
phone
email
department
designation
overtime_method
overtime_rate
```

Import workflow:

1. Admin downloads the template.
2. Admin fills employee details.
3. Admin uploads the file.
4. Server validates file type, size, headers and every row.
5. Show a preview with valid and invalid rows.
6. Detect duplicate employee codes and existing employees.
7. Explain errors with row numbers.
8. Admin confirms import.
9. Import valid rows in safe batches/transactions.
10. Show created, skipped and failed counts.

Never silently overwrite existing employees. Make duplicate handling explicit. Validate dates, salary values and overtime settings. Protect exported spreadsheets against formula injection. Support 100–500 employees without timeouts or a frozen interface.

# 11. Working Calendar and Weekly OFF

The current stated policy is six working days followed by one paid weekly OFF day. The exact scheduling model must be confirmed.

Support configurable:

- Working weekdays or rolling cycle.
- Weekly OFF configuration.
- Employee/group-specific schedules if needed.
- Effective-from date.
- Public holidays.
- Calendar exceptions.

Do not assume a specific weekday is the OFF day.

Weekly OFF days are paid and must not cause absence deductions. If an employee works on an OFF day, the admin can record the work and apply the configured overtime/compensation policy.

# 12. Daily Attendance

Manual attendance entry by the administrator is a core requirement. No biometric, GPS or automatic device integration is required in the MVP.

## Attendance statuses

- Present
- Absent
- Weekly OFF
- Paid Leave
- Unpaid Leave
- Public Holiday
- Half Day, if enabled
- Unmarked

`Unmarked` is a system state. It must never be silently converted to `Absent`.

## Attendance screen

Provide a fast daily table:

| Employee ID | Employee Name | Status | Check-in | Check-out | Overtime | Notes |
|---|---|---|---|---|---|---|

Features:

- Select date.
- Search employee.
- Filter by department/status.
- Bulk mark attendance.
- Mark all eligible employees Present, with confirmation.
- Edit individual status.
- Save changes.
- Show unsaved changes.
- Show unmarked count.
- View and correct historical attendance.
- Keyboard-friendly entry.

Do not automatically mark employees absent when no record exists. Payroll finalization must be blocked while required attendance is unmarked.

Enforce one attendance record per employee per date:

```text
UNIQUE(employee_id, attendance_date)
```

Every correction must record:

- Employee and date.
- Previous and new values.
- Admin who changed it.
- Timestamp.
- Reason, where required.

Use transactions or safe batch processing for bulk changes.

# 13. Overtime Management

Overtime rates may differ by employee. The system must support employee-specific, effective-dated rules.

## MVP methods

1. Fixed QAR per hour.
2. Manually entered and approved overtime amount.

Future/configurable methods:

3. Salary-derived hourly base multiplied by a configured factor.
4. Fixed amount per shift.

Do not implement a multiplier until the company confirms the hourly base and multiplier.

## Overtime categories

Where required:

- Normal working day.
- Weekly OFF day.
- Public holiday.

Each category may have a separate rule. Do not invent Qatar legal overtime rates.

## Overtime entry fields

- Employee.
- Overtime date.
- Duration in minutes.
- Category.
- Applied calculation method/rule.
- Calculated or manually entered amount.
- Notes.
- Approval status.
- Created by / approved by.

Store duration as integer minutes, not floating-point hours.

For fixed hourly rate:

```text
overtime_amount = (approved_minutes / 60) * hourly_rate
```

For multiplier:

```text
overtime_hourly_rate = configured_hourly_base * multiplier
overtime_amount = (approved_minutes / 60) * overtime_hourly_rate
```

For manual amount:

```text
overtime_amount = admin_approved_amount
```

Workflow: admin selects employee/date, enters duration or amount, reviews calculation and approves. Only approved overtime is included in payroll. Preserve a snapshot of the applied rule so later rate changes do not alter historical entries or locked payroll.

# 14. Salary Calculation Engine

This is the most critical component. Implement it as a dedicated server-side service with comprehensive unit tests. Do not put payroll formulas in React components or trust totals submitted by the browser.

## Inputs

For each employee and payroll period:

- Basic monthly salary effective during the period.
- Salary divisor policy.
- Scheduled working days.
- Present days.
- Absence days.
- Weekly OFF days.
- Paid leave.
- Unpaid leave.
- Half-day equivalents, if enabled.
- Approved overtime.
- Additional earnings/deductions, if enabled.

## Configurable salary divisor

Support:

- Fixed 30 days.
- Actual calendar days in the month.
- Scheduled working days.
- Custom divisor.

The company must select its policy. Never hardcode 30.

## Illustrative calculation

```text
daily_rate = basic_monthly_salary / configured_salary_divisor

absence_deduction =
    daily_rate * unpaid_absence_equivalent_days

basic_salary_payable =
    basic_monthly_salary - absence_deduction

final_salary =
    basic_salary_payable
    + approved_overtime_amount
    + approved_additional_earnings
    - approved_other_deductions
```

The meaning of `unpaid_absence_equivalent_days` must be determined by the approved company policy. Do not automatically count weekly OFF, paid leave or public holidays as absences.

## Attendance treatment

| Attendance | Default treatment |
|---|---|
| Present | No absence deduction |
| Absent | Deduct according to approved policy |
| Weekly OFF | Paid; no absence deduction |
| Paid Leave | No deduction |
| Unpaid Leave | Deduct according to approved policy |
| Public Holiday | Follow configured policy |
| Half Day | Follow configured policy |
| Unmarked | Block payroll finalization |

## Example only

Assumptions, not legal advice or a prescribed Qatar payroll formula:

- Basic monthly salary: QAR 3,000.
- Divisor: 30.
- Unpaid absence: 2 days.
- Weekly OFF: 4 days.
- Approved overtime: 10 hours.
- Overtime rate: QAR 15/hour.

```text
Daily rate = 3000 / 30 = QAR 100
Absence deduction = 100 * 2 = QAR 200
Basic salary payable = 3000 - 200 = QAR 2,800
Overtime = 10 * 15 = QAR 150
Final salary = 2800 + 150 = QAR 2,950
```

Weekly OFF days do not cause deductions.

## Calculation transparency

For every employee, show:

- Basic salary.
- Effective salary period.
- Divisor and daily rate.
- Scheduled working days.
- Present days.
- Absence days.
- Weekly OFF days.
- Paid and unpaid leave.
- Absence deduction.
- Overtime minutes/hours.
- Overtime rule and rate.
- Overtime amount.
- Additional earnings.
- Other deductions.
- Net salary.

Provide a “How was this salary calculated?” view with the actual inputs, formula and result.

## Money precision

Use PostgreSQL `NUMERIC` and Prisma `Decimal` for authoritative monetary values. Do not use JavaScript floating-point arithmetic for payroll. Define and test a consistent rounding policy, including when rounding occurs. Display currency as QAR.

# 15. Monthly Payroll

## Payroll statuses

- Draft
- Needs Attention
- Ready for Review
- Approved
- Locked

## Workflow

1. Admin selects month and year.
2. System gathers attendance, effective salary rules and approved overtime.
3. System calculates each employee's salary.
4. System validates missing attendance, invalid salary history and unapproved overtime.
5. System displays warnings and blocks finalization where necessary.
6. Admin reviews employee calculations.
7. Admin approves payroll.
8. Admin locks payroll.
9. System generates payslips and reports.

## Payroll table

| Employee | Basic Salary | Present | Absent | Weekly OFF | Deduction | OT | Net Salary |
|---|---:|---:|---:|---:|---:|---:|---:|

Provide search, filters, sorting, pagination, monthly totals and employee-level calculation details.

## Locking and historical integrity

After locking:

- Prevent ordinary edits to the payroll period and its items.
- Preserve snapshots of salary, divisor, attendance totals, overtime rules and calculation results.
- Prevent duplicate payroll generation for the same employee and period.
- Require an explicit reopen action with a reason.
- Record approval, locking and reopening in audit logs.

A future salary or overtime-rate change must never modify an already locked payroll.

# 16. Payslips and Reports

## Payslip fields

- Company name.
- Employee name and ID.
- Department/designation, if available.
- Payroll month.
- Basic salary.
- Attendance summary.
- Weekly OFF days.
- Paid/unpaid leave.
- Absence deduction.
- Overtime hours and amount.
- Additional earnings.
- Other deductions.
- Net salary.
- Generated date.

Provide PDF download and print. Allow individual payslip downloads and a ZIP/bulk export if practical.

## Reports

- Daily attendance.
- Monthly attendance summary.
- Individual attendance history.
- Monthly payroll.
- Individual payslip.
- Overtime.
- Absence.
- Unmarked attendance.
- Employee list.

Export CSV, XLSX and PDF. Protect spreadsheet exports against formula injection.

# 17. UI/UX Requirements

Build a professional, desktop-first interface suitable for daily office use.

Requirements:

- Clear sidebar navigation.
- Clean data tables.
- Fast employee search.
- Pagination and filters.
- Clear status indicators.
- Keyboard-friendly attendance entry.
- Confirmation dialogs for bulk actions and payroll locking.
- Unsaved-change indicators.
- Loading, empty, success and error states.
- Responsive layout for smaller screens.
- Minimal, purposeful animation.

Prioritize speed, accuracy and clarity over decorative design.

# 18. Suggested Database Models

The agent may refine names and relations, but must preserve the business requirements, constraints and historical integrity.

## User

```text
id
username
email
password_hash
role
is_active
created_at
updated_at
last_login_at
```

## Employee

```text
id
employee_code
full_name
phone
email
department
designation
joining_date
employment_status
created_at
updated_at
```

## EmployeeSalaryHistory

```text
id
employee_id
basic_monthly_salary
currency
effective_from
effective_to
created_by
created_at
```

## EmployeeOvertimeRule

```text
id
employee_id
method
fixed_hourly_rate
multiplier
hourly_base_method
fixed_shift_amount
effective_from
effective_to
created_by
created_at
```

## CompanySettings

```text
id
company_name
currency
timezone
salary_divisor_method
custom_salary_divisor
weekly_off_configuration
rounding_policy
created_at
updated_at
```

## AttendanceRecord

```text
id
employee_id
attendance_date
status
check_in
check_out
notes
created_by
updated_by
created_at
updated_at
```

Unique constraint: `(employee_id, attendance_date)`.

## AttendanceAuditLog

```text
id
attendance_record_id
employee_id
attendance_date
old_values
new_values
reason
changed_by
changed_at
```

## OvertimeEntry

```text
id
employee_id
overtime_date
duration_minutes
overtime_category
applied_rule_snapshot
amount
status
notes
created_by
approved_by
created_at
updated_at
```

## PayrollPeriod

```text
id
period_start
period_end
status
salary_policy_snapshot
created_by
approved_by
approved_at
locked_at
created_at
updated_at
```

## PayrollItem

```text
id
payroll_period_id
employee_id
basic_salary_snapshot
divisor_snapshot
daily_rate_snapshot
scheduled_days
present_days
weekly_off_days
paid_leave_days
unpaid_leave_days
absent_days
half_day_equivalent
absence_deduction
overtime_minutes
overtime_amount
other_earnings
other_deductions
net_salary
calculation_breakdown
created_at
```

Unique constraint: `(payroll_period_id, employee_id)`.

## AuditLog

```text
id
actor_user_id
action
entity_type
entity_id
before_data
after_data
reason
created_at
```

Never put passwords, database credentials or session tokens in audit logs.

Add appropriate foreign keys, indexes and constraints. Use database-level constraints wherever practical. Define monetary columns with appropriate decimal precision and scale.

# 19. Suggested Project Structure

```text
company-payroll/
├── app/
│   ├── (auth)/login/
│   ├── (dashboard)/
│   │   ├── dashboard/
│   │   ├── employees/
│   │   ├── attendance/
│   │   ├── overtime/
│   │   ├── payroll/
│   │   ├── reports/
│   │   └── settings/
│   └── api/
├── components/
│   ├── layout/
│   ├── employees/
│   ├── attendance/
│   ├── overtime/
│   ├── payroll/
│   └── ui/
├── lib/
│   ├── auth/
│   ├── db/
│   ├── validation/
│   ├── permissions/
│   ├── dates/
│   └── exports/
├── services/
│   ├── employee.service.ts
│   ├── attendance.service.ts
│   ├── overtime.service.ts
│   ├── payroll-calculation.service.ts
│   └── payroll-period.service.ts
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── docs/
│   ├── architecture.md
│   ├── salary-policy.md
│   ├── local-setup.md
│   ├── deployment.md
│   ├── backup-restore.md
│   └── test-reports/
├── .env.example
├── .gitignore
├── README.md
└── package.json
```

# 20. Server Operations / API

Use Next.js route handlers and/or server actions consistently. Validate inputs with Zod. All critical calculations and writes must happen server-side.

Suggested operation groups:

```text
/auth/login
/auth/logout
/auth/me

/employees
/employees/:id
/employees/import
/employees/export

/attendance?date=YYYY-MM-DD
/attendance/bulk
/attendance/:id
/attendance/history

/overtime
/overtime/:id
/overtime/bulk
/overtime/:id/approve

/payroll/periods
/payroll/periods/:id/preview
/payroll/periods/:id/items
/payroll/periods/:id/approve
/payroll/periods/:id/lock
/payroll/periods/:id/reopen

/reports/attendance
/reports/payroll
/reports/overtime
/reports/employees

/settings
```

The browser must never be trusted to provide authoritative salary totals, role assignments or approval status.

# 21. Security and Privacy

Salary and attendance information is confidential.

Implement:

- Secure authentication and server-side authorization.
- Password hashing.
- HTTP-only secure cookies.
- Login rate limiting.
- Input and file validation.
- Parameterized/ORM-managed database access.
- HTTPS in production.
- Environment-based secrets.
- Audit logging.
- Payroll locking.
- Safe import/export.
- Secure error handling.
- Least-privilege access.

Do not expose database credentials, password hashes, session tokens or unnecessary employee information. Avoid collecting sensitive personal data that is not required.

# 22. Backup and Recovery

A hosted database is not automatically a complete backup plan.

The agent must:

1. Check the current Prisma Postgres backup/export capabilities and free-tier limitations.
2. Document a repeatable database export process.
3. Document restore instructions.
4. Test restoring a backup into a non-production database.
5. Define backup frequency and retention.
6. Keep backups encrypted and access-controlled.
7. Document recovery limitations.

Do not claim backups are verified until a restore test succeeds.

# 23. Testing Requirements

Testing is mandatory. Payroll calculations require unit tests before being used with real employee data.

## Salary calculation tests

1. No absences.
2. One absence.
3. Multiple absences.
4. Weekly OFF does not deduct salary.
5. Paid leave does not deduct salary.
6. Unpaid leave follows configured policy.
7. Half-day treatment.
8. Unmarked attendance blocks finalization.
9. Fixed hourly overtime.
10. Different overtime rates per employee.
11. Overtime rule changes do not alter historical payroll.
12. Fixed 30-day divisor.
13. Actual calendar-day divisor.
14. Scheduled-working-day divisor.
15. Mid-month joining.
16. Mid-month leaving.
17. Decimal precision and rounding.
18. Payroll locking.
19. Payroll reopening audit.
20. Invalid salary/overtime values.

## Attendance tests

- Bulk marking 100+ employees.
- Duplicate attendance prevention.
- Historical corrections and audit.
- Weekly OFF handling.
- Unmarked attendance detection.
- Concurrent update handling.

## Import tests

- Valid CSV and XLSX.
- Duplicate employee codes.
- Missing required fields.
- Invalid dates.
- Negative or malformed salary.
- Invalid overtime settings.
- Large imports.
- Spreadsheet formula injection.

## End-to-end scenario

Create 120 dummy employees in a test environment:

1. Import employees.
2. Assign different salaries.
3. Assign different overtime rates.
4. Configure weekly OFF policy.
5. Mark attendance for a complete test month.
6. Verify weekly OFF is paid.
7. Add overtime for selected employees.
8. Leave some attendance unmarked.
9. Verify payroll finalization is blocked.
10. Resolve missing attendance.
11. Generate payroll preview.
12. Verify calculations against independently computed expected values.
13. Approve and lock payroll.
14. Generate payslips.
15. Export consolidated payroll.
16. Change a salary effective in a future period.
17. Verify locked historical payroll remains unchanged.

Target: usable for 100–500 employees on a normal office computer.

# 24. Development Phases

Develop phase by phase. Do not implement everything in one uncontrolled pass.

## Phase 0: Requirements and Architecture

Do not write application code yet.

Return:

- Product understanding.
- Confirmed requirements.
- Missing business rules.
- Proposed architecture.
- Prisma ORM version and compatibility rationale.
- Prisma Postgres connection strategy.
- Proposed database schema.
- Authentication design.
- Attendance design.
- Salary calculation design.
- Overtime design.
- Worked calculation example.
- Local development plan.
- Free-tier hosting assessment.
- Backup/recovery plan.
- Testing strategy.
- Risks and timeline.

**Stop and wait for explicit owner approval.**

## Phase 1: Foundation

- Initialize Next.js and TypeScript.
- Configure styling and UI components.
- Install compatible Prisma ORM.
- Configure Prisma Postgres.
- Configure pooled/direct connection usage as required.
- Create Prisma Client singleton.
- Create migrations.
- Create secure admin setup.
- Implement authentication.
- Implement protected dashboard layout.

Acceptance: admin can log in and read/write to the intended Prisma Postgres database.

## Phase 2: Employee Management

- Employee CRUD.
- Effective-dated salary history.
- Overtime configuration.
- CSV/XLSX import and validation.
- Search, filter and export.

Acceptance: admin can import and manage 100+ employees.

## Phase 3: Attendance

- Working calendar and weekly OFF configuration.
- Attendance grid.
- Bulk marking.
- Historical view and corrections.
- Audit logs.
- Unmarked attendance detection.

Acceptance: admin can quickly mark daily attendance and correct records safely.

## Phase 4: Overtime

- Overtime entry.
- Employee-specific rates.
- Fixed hourly and manual amount methods.
- Approval workflow.
- History and rule snapshots.

Acceptance: different employees can have different overtime rates and approved amounts.

## Phase 5: Salary Calculation

- Configurable divisor.
- Absence and leave calculations.
- Weekly OFF treatment.
- Overtime aggregation.
- Decimal precision and rounding.
- Transparent breakdown.
- Unit tests.

Acceptance: all salary calculation tests pass.

## Phase 6: Payroll

- Monthly payroll generation.
- Preview and validation.
- Approval and locking.
- Reopening audit.
- Payslips.
- CSV/XLSX/PDF reports.

Acceptance: admin can review and lock a complete monthly payroll.

## Phase 7: Security and Reliability

- Security review.
- Authorization tests.
- Import/export tests.
- Performance tests.
- Error handling.
- Audit review.
- Backup/restore test.

Acceptance: no known critical calculation, data-integrity or security defects remain.

## Phase 8: Deployment

- Production configuration.
- Hosting selection.
- Encrypted environment variables.
- Database connectivity.
- Migration procedure.
- Domain and HTTPS.
- Production smoke tests.
- Free-tier limitation documentation.

Acceptance: application works in the selected hosting environment.

# 25. Mandatory Instructions for the Coding Agent

1. Read the entire specification before starting.
2. Do not skip Phase 0.
3. First provide a detailed implementation plan.
4. Wait for explicit approval before coding.
5. Use the existing Prisma Postgres database.
6. Do not create another database.
7. Do not reuse the previously exposed database credential.
8. Never print credentials in reports or source code.
9. Verify current Prisma configuration and version compatibility.
10. Use Next.js App Router and TypeScript strict mode.
11. Keep database operations server-side.
12. Keep payroll calculations in dedicated tested services.
13. Never hardcode salary formulas or the salary divisor.
14. Never deduct weekly OFF days.
15. Never convert unmarked attendance into absence automatically.
16. Block payroll finalization while required attendance is unresolved.
17. Use Decimal/Numeric for money.
18. Preserve historical salary and overtime rules.
19. Preserve locked payroll snapshots.
20. Implement audit logging.
21. Use transactions for critical operations.
22. Do not add unrelated HRMS features.
23. Do not use fake production data.
24. Do not claim a feature is complete without test evidence.
25. Do not claim Qatar Labour Law or WPS compliance without separately verified requirements and implementation.
26. Do not promise unlimited free database or hosting.
27. Maintain technical reports after every phase.
28. Ensure the project can be reproduced from a clean Git clone.
29. Explain proposed architecture changes before implementing them.

# 26. Technical Report Requirements

After each phase, create a report under:

`docs/test-reports/`

Each report must include:

- Phase name and completion status.
- Implementation summary.
- Files created and modified.
- Database/schema changes.
- Migrations created and applied.
- Features implemented.
- Tests executed and exact results.
- Known issues.
- Remaining work.
- Recommended next phase.

Do not mark a phase complete while critical tests are failing.

# 27. Required First Response from the Agent

The agent's first response must contain:

1. Complete understanding of the product.
2. Confirmed business requirements.
3. Questions for unresolved business rules.
4. Proposed architecture.
5. Prisma ORM version choice and rationale.
6. Current official Prisma Postgres connection configuration.
7. Proposed database schema.
8. Authentication architecture.
9. Attendance architecture.
10. Salary calculation engine design.
11. Overtime calculation design.
12. Worked salary calculation example.
13. Local development setup.
14. Free-tier hosting assessment.
15. Backup and recovery approach.
16. Testing strategy.
17. Risks, dependencies and estimated phases.

**STOP AFTER THIS RESPONSE. DO NOT START IMPLEMENTATION UNTIL THE OWNER EXPLICITLY APPROVES THE PLAN.**

# 28. Final Product Acceptance Criteria

The finished application must allow the administrator to:

1. Open the application from a desktop browser.
2. Log in securely.
3. Import 100+ employees.
4. Assign each employee a basic monthly salary in QAR.
5. Configure individual overtime rates.
6. Configure the six-working-days/one-paid-OFF-day schedule.
7. Manually mark daily attendance.
8. Enter and approve overtime.
9. Automatically calculate monthly salaries.
10. View every employee's complete calculation breakdown.
11. Identify missing attendance and payroll warnings.
12. Approve and lock monthly payroll.
13. Generate individual payslips.
14. Download consolidated monthly payroll reports.
15. Preserve historical payroll accurately when future settings change.

**The administrator should not need to calculate each employee's monthly salary manually.**

The administrator enters employee information, attendance and overtime. The application calculates, explains, stores and reports the salary.

---

**END OF SPECIFICATION**