# System Architecture — Refined Radiance Attendance & Payroll

## Overview
A desktop-first, modular **Next.js 16 (App Router) + TypeScript (strict)** monolith backed by **Prisma Postgres (`prisma.io`)** via **Prisma ORM 7.10.1 (`@prisma/adapter-pg`)**. No microservices, Redis, or separate backend processes are required.

```text
Browser (Admin Desktop)
  │  HTTPS · HttpOnly SameSite=Lax Session Cookie · CSRF Origin Verification
  ▼
Next.js App Router (Vercel Node.js Runtime)
  ├── app/(auth)/login          → Asymmetric split authentication screen
  ├── app/(dashboard)/*         → Protected Server Components (requireAdminPage)
  ├── app/api/*                 → REST Route Handlers (requireAdminApi + Zod)
  ├── services/                 → Pure & transactional domain business logic
  │     ├── employee.service.ts
  │     ├── employee-import-export.service.ts
  │     ├── settings.service.ts
  │     ├── attendance.service.ts
  │     ├── overtime.service.ts
  │     ├── payroll-calculation.service.ts  ← pure Decimal.js engine
  │     ├── payroll-period.service.ts       ← snapshots & lock state machine
  │     ├── pdf-generator.service.ts        ← pdfkit & jszip
  │     └── report.service.ts               ← formula-safe CSV/XLSX exports
  └── lib/db/prisma.ts          → Lazy PrismaClient singleton (pooled DATABASE_URL)
        │
        ▼
Prisma Postgres (PostgreSQL 17)
  • Pooled URL (`DATABASE_URL`) for app runtime
  • Direct URL (`DIRECT_URL`) for CLI migrations & pg_dump backups
```

## Security Boundaries
- **Authentication:** Argon2id password hashing (`@node-rs/argon2`). Opaque 32-byte random session tokens stored exclusively as SHA-256 hashes in PostgreSQL (`sessions` table).
- **Rate Limiting:** PostgreSQL-backed `login_attempts` throttling (5 failures / 15 min per identifier, 20 / 15 min per IP).
- **Authorization:** Server-side `requireAdminApi()` / `requireAdminPage()` guards on every protected route and layout; browser role claims are never trusted.
- **CSRF & Headers:** `Origin`/`Host` verification on all 22 mutating endpoints; `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.
- **Financial & Historical Integrity:**
  - PostgreSQL `NUMERIC` / Prisma `Decimal` (`decimal.js`) for all money math.
  - `UNIQUE(employee_id, attendance_date)` + optimistic locking (`version`).
  - `UNIQUE(year, month)` + `UNIQUE(payroll_period_id, employee_id)`.
  - Immutable JSON snapshots on `OvertimeEntry.appliedRuleSnapshot` and `PayrollItem.calculationBreakdown`.
  - Audit logs (`audit_logs`, `attendance_audit_logs`) with sensitive keys redacted.
  - Formula-injection neutralization (`sanitizeSpreadsheetCell`) on all CSV/XLSX exports.

## Data Ops Efficiency (100–500 Staff)
- Bulk employee imports commit in 50-row chunks via `createMany`.
- Attendance and payroll previews batch reads using `Promise.all` and group in memory (zero N+1 query loops).
- Unmarked attendance rows are absent from `attendance_records` and never auto-converted to `ABSENT`.

