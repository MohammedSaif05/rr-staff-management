# Deployment Guide (Vercel + Prisma Postgres)

**Hosting target:** Vercel  
**Database target:** Prisma Postgres (`prisma.io`)

> **Important Licensing Notice:** Vercel's **Hobby (free)** plan is restricted to **personal, non-commercial use** under Vercel's Terms of Service. Because this application manages payroll for a company, production commercial use should be deployed on **Vercel Pro** (or another provider permitting commercial workloads).

## Environment Variables (Vercel Project Settings)
Configure these as **Encrypted Environment Variables** in Production (and Preview if using a separate non-production DB):

| Variable | Value |
|---|---|
| `DATABASE_URL` | Fresh **pooled** Prisma Postgres URL (`...pooled.db.prisma.io...`) |
| `DIRECT_URL` | Fresh **direct** Prisma Postgres URL (only needed if running migrations in CI/CD) |
| `AUTH_SECRET` | Strong random 32+ byte base64url string |
| `APP_URL` | Production HTTPS URL (e.g., `https://payroll.yourcompany.com`) |
| `COMPANY_TIMEZONE` | `Asia/Qatar` |
| `DEFAULT_CURRENCY` | `QAR` |

Never prefix database or authentication secrets with `NEXT_PUBLIC_`.

## Build & Start
- **Build command:** `npm run build` (`prisma generate && next build`)
- **Framework preset:** Next.js
- **Node.js runtime:** Standard Node.js runtime (required for `@node-rs/argon2` and `@prisma/adapter-pg` — do **not** force Edge runtime on auth/DB routes)

## Production Database Migrations
Run migrations manually from a trusted environment or controlled CI step (never inside `next build` on preview deploys):
```bash
npx prisma migrate deploy
```

## Prisma Postgres Free-Tier Limits to Monitor
- **2 GB** storage
- **200,000 SQL operations/month** (hard pause until next month when reached; no auto-billing, no data deletion)
- **500** pooled connections / **45** direct connections
- **No automated daily backup snapshots** on Free tier; **12-hour PITR only**

For production payroll records, upgrading Prisma Postgres to **Starter ($10/mo)** enables daily automated snapshots (7-day retention) and 24-hour PITR. Regardless of tier, follow `docs/backup-restore.md` (to be completed with a verified restore drill in Phase 7).

