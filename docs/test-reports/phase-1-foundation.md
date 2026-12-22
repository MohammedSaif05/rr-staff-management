# Phase 1 Technical Report — Foundation

**Phase:** Phase 1 — Foundation  
**Status:** Complete (All automated checks, migration, admin bootstrap, and live DB smoke tests passed)  
**Date:** 2026-12-22  

## 1. Implementation Summary
Initialized the desktop-first Next.js 16 (App Router) + TypeScript strict-mode application configured for **Vercel** hosting and **Prisma Postgres (`prisma.io`)** using **Prisma ORM 7.10.1 (stable)**. Implemented Argon2id password hashing, server-managed DB sessions with HTTP-only cookies, DB-backed login rate limiting, same-origin CSRF checks, lazy Prisma Client singleton with `@prisma/adapter-pg`, a secure interactive admin bootstrap script, the protected dashboard shell with all 7 navigation modules, and a real DB-backed Dashboard KPI view (zero fake data).

## 2. Files Created / Modified
- **Config & Docs:** `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `prisma.config.ts`, `.gitignore`, `.env.example`, `README.md`, `docs/local-setup.md`, `docs/deployment.md`
- **Database:** `prisma/schema.prisma`, `prisma/seed-admin.ts`, `lib/db/prisma.ts`
- **Auth & Security:** `lib/auth/password.ts`, `lib/auth/session.ts`, `lib/auth/rate-limit.ts`, `lib/validation/auth.ts`, `lib/permissions/require-admin.ts`, `lib/audit/audit-log.ts`
- **Utilities:** `lib/utils.ts`, `lib/dates/qatar.ts`
- **API Route Handlers:**
  - `app/api/auth/login/route.ts`
  - `app/api/auth/logout/route.ts`
  - `app/api/auth/me/route.ts`
  - `app/api/health/route.ts`
- **UI & Pages:**
  - `app/globals.css`, `app/layout.tsx`, `app/page.tsx`
  - `components/ui/button.tsx`, `input.tsx`, `card.tsx`, `badge.tsx`
  - `components/auth/login-form.tsx`
  - `components/layout/app-shell.tsx`, `components/layout/phase-placeholder.tsx`
  - `app/(auth)/login/page.tsx`
  - `app/(dashboard)/layout.tsx`
  - `app/(dashboard)/dashboard/page.tsx`, `loading.tsx`
  - `app/(dashboard)/employees/page.tsx`, `attendance/page.tsx`, `overtime/page.tsx`, `payroll/page.tsx`, `reports/page.tsx`, `settings/page.tsx`
- **Tests:** `tests/unit/foundation.test.ts`

## 3. Database / Schema Changes
Defined the complete normalized PostgreSQL schema in `prisma/schema.prisma` (Decimal precision for money, `@db.Date` for calendar dates, `Timestamptz` for timestamps):
- `User`, `Session`, `LoginAttempt`
- `CompanySettings`, `PublicHoliday`
- `Employee`, `EmployeeSalaryHistory`, `EmployeeOvertimeRule`
- `AttendanceRecord` (`UNIQUE(employee_id, attendance_date)`), `AttendanceAuditLog`
- `OvertimeEntry`
- `PayrollPeriod` (`UNIQUE(year, month)`), `PayrollItem` (`UNIQUE(payroll_period_id, employee_id)`)
- `AuditLog`

## 4. Migrations Created and Applied
- Applied migration **`20261222102550_init`** (`prisma/migrations/20261222102550_init/migration.sql`) directly against the hosted Prisma Postgres database using `DIRECT_URL`.
- Initialized the `CompanySettings` singleton row (`currency: QAR`, `timezone: Asia/Qatar`, `policyConfirmed: false`) and seeded the initial `ADMIN` account (credentials stored exclusively as an Argon2id hash; never stored in source or reports).

## 5. Features Implemented
- Prisma 7 config with `DIRECT_URL` preference for CLI migrations and pooled `DATABASE_URL` via `@prisma/adapter-pg` at runtime.
- Lazy `PrismaClient` singleton safe for Next.js static route collection during Vercel builds.
- Argon2id password hashing (`@node-rs/argon2`) and SHA-256 hashed server-side sessions stored in Postgres.
- Cookie flags: `HttpOnly`, `SameSite=Lax`, `Secure` (production HTTPS).
- PostgreSQL-backed login rate limiting (5 failures / 15 min per identifier, 20 / 15 min per IP).
- Origin/Host CSRF protection on state-changing auth routes.
- Security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- Protected dashboard layout redirecting unauthenticated requests to `/login`.
- Real DB-backed Dashboard KPI cards (active staff, present, absent, weekly OFF, unmarked, approved overtime, payroll estimate, period status) and pending-policy banner.
- Clean desktop-first sidebar navigation covering all 7 specification modules.

## 6. Tests Executed and Exact Results
| Check | Result |
|---|---|
| `npm install` + `prisma generate` | **Passed** — Prisma Client `7.10.1` generated to `.\generated\prisma` in `105ms` |
| `npx prisma validate` | **Passed** — `The schema at prisma\schema.prisma is valid` |
| `npm run typecheck` (`tsc --noEmit`) | **Passed** — 0 errors |
| `npm test` (`vitest run`) | **Passed** — `1 passed (1)`, `4 passed (4)` in `573ms` |
| `npm run build` (`prisma generate && next build`) | **Passed** — Compiled in `486ms`, TypeScript passed in `1887ms`, all 14 routes built cleanly |
| Live DB migration (`npx prisma migrate dev --name init`) | **Passed** — `20261222102550_init` applied cleanly to Prisma Postgres (`db.prisma.io:5432`) |
| Live pooled connection & admin seed | **Passed** — `SELECT 1` returned `[{"ok":1}]`; initial `ADMIN` user and `CompanySettings` created |
| Live smoke test (`/api/health`, `/api/auth/login`, `/api/auth/me`, `/dashboard`, `/api/auth/logout`) | **Passed** — health `200 connected`, bad login `401`, valid login `200`, me `200 ADMIN`, dashboard `200`, logout `200`, me after logout `401` |

## 7. Known Issues & Notes
- `npm audit` reported 7 transitive advisories from initial dependency resolution (no `--force` applied blindly); review during Phase 7 security audit.
- **Commercial hosting note:** Vercel's Hobby (free) plan prohibits commercial company use per Vercel ToS; production deployment for a company should use Vercel Pro (documented in `docs/deployment.md`).
- **Backup note:** Prisma Postgres Free has no automated daily backup snapshots (12h PITR only). External encrypted `pg_dump` backups and a verified restore drill are planned before real payroll data rollout (Phase 7).
- **Business rules:** The 13 unresolved salary/attendance/overtime rules from `instruction.md` Section 2 remain configurable and must be confirmed before finalizing Phase 3/5 calculation policies.

## 8. Remaining Work for Phase 1 Acceptance
None — Phase 1 acceptance criteria are fully met (admin can log in and read/write to the intended Prisma Postgres database).

> **Security Follow-Up:** Rotate the Prisma Postgres credentials in Prisma Console and update the admin account password to a unique 12+ character passphrase before entering real employee/payroll data in production.

## 9. Recommended Next Phase
**Phase 2 — Employee Management** (employee CRUD, effective-dated salary history with overlap prevention, per-employee overtime rules, and CSV/XLSX bulk import/export).

