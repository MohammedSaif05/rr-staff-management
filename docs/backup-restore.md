# Backup & Recovery Runbook (Prisma Postgres)

> **Important Status Notice:** Automated backup verification via restore drill is **pending** because PostgreSQL client binaries (`pg_dump` / `pg_restore`) are not currently installed on this Windows workstation. **Do not treat backups as verified until Step 4 (Restore Drill) succeeds into a separate non-production database.**

## Why External Backups Are Mandatory
On the **Prisma Postgres Free Tier**:
- **No automated daily backup snapshots** are included.
- Only **12-hour Point-in-Time Recovery (PITR)** is available.
- Upgrading to **Prisma Postgres Starter ($10/mo)** adds automated daily snapshots (7-day retention) and 24-hour PITR — recommended before live production payroll.

Even with paid snapshots, maintain independent encrypted off-site dumps before and after every monthly payroll lock.

## 1. Prerequisites
Install PostgreSQL 17 client tools (`pg_dump` and `pg_restore`) plus `age` (or GPG) for encryption.

## 2. Export Backup Command (using `DIRECT_URL`)
Use the **direct** connection string (never the pooled URL):

```bash
# Linux / macOS / WSL / Git Bash
export DIRECT_URL="YOUR_DIRECT_URL_FROM_PASSWORD_MANAGER"
TIMESTAMP=$(date -u +%Y%m%dT%H%M%SZ)
pg_dump "$DIRECT_URL" --format=custom --no-owner --no-privileges --file="refined-radiance-${TIMESTAMP}.dump"

# Encrypt before storing off-machine (age example)
age -p -o "refined-radiance-${TIMESTAMP}.dump.age" "refined-radiance-${TIMESTAMP}.dump"
rm -f "refined-radiance-${TIMESTAMP}.dump"
```

*(Never commit `.dump`, `.sql.gz`, `.age`, or `.gpg` files to Git — already excluded by `.gitignore`.)*

## 3. Recommended Backup Schedule & Retention
| Event | Frequency | Retention |
|---|---|---|
| Routine backup | Weekly (Sunday evening) | Keep last 4 weekly dumps |
| Pre-payroll close | Before approving/locking each month | Keep 12+ months |
| Post-payroll close | Immediately after locking each month | Keep 24+ months (encrypted archive) |

Store encrypted backups in at least **two** access-controlled locations (e.g., encrypted company drive + restricted cloud vault).

## 4. Restore Procedure & Verification Drill
Always restore into a **separate empty non-production database** first to avoid overwriting live data:

```bash
# 1. Decrypt archive
age -d -o restore-test.dump refined-radiance-YYYYMMDDTHHMMSSZ.dump.age

# 2. Restore into a separate test database (NEVER production!)
pg_restore --clean --if-exists --no-owner --no-privileges -d "$TEST_DIRECT_URL" restore-test.dump

# 3. Verify row counts & locked payroll net totals match production
psql "$TEST_DIRECT_URL" -c "SELECT count(*) FROM employees; SELECT year, month, status FROM payroll_periods ORDER BY year DESC, month DESC LIMIT 6;"

# 4. Delete plaintext dump immediately after verification
rm -f restore-test.dump
```

## 5. Prisma Console Recovery
If an accidental deletion occurred within your plan's PITR window (12h Free / 24h Starter / 7d Pro / 30d Business), open Prisma Console → **Backups** → **Restore to a new database** (never overwrite production directly until you have inspected the restored rows).

## 6. Known Recovery Limitations
- Free-tier databases have **0 automated daily snapshots**; if `pg_dump` is skipped and an error goes unnoticed beyond 12 hours, recovery may not be possible.
- Restore drills must be repeated quarterly and after any major Prisma schema migration.

