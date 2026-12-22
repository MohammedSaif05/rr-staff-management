# Local Setup Guide

## Prerequisites
- Node.js 22+ (verified locally on `v24.15.0`)
- npm 10+ (verified locally on `11.12.1`)
- Your existing **Prisma Postgres** project (`prisma.io`) with **freshly rotated credentials**

> **Security:** If any previous database credential was pasted into chat or logs, revoke it in Prisma Console before continuing. Never commit `.env` files or paste secrets into chat.

## 1. Install Dependencies
```bash
npm install
```
This automatically runs `prisma generate` via `postinstall` and generates the Prisma 7 client into `generated/prisma/`.

## 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```powershell
Copy-Item .env.example .env
```

Fill in `.env` locally:
- `DATABASE_URL` — your fresh **pooled** Prisma Postgres connection string (used at runtime)
- `DIRECT_URL` — your fresh **direct** Prisma Postgres connection string (used by Prisma CLI migrations and `pg_dump`)
- `AUTH_SECRET` — generate a random secret:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
  ```
- `APP_URL="http://localhost:3000"`
- `COMPANY_TIMEZONE="Asia/Qatar"`
- `DEFAULT_CURRENCY="QAR"`

## 3. Run Database Migrations
```bash
npx prisma migrate dev --name init
```
Check connectivity:
```bash
npx prisma validate
```

## 4. Create the Initial Admin Account
```bash
npm run seed:admin
```
Follow the interactive prompts (password minimum: 12 characters, stored hashed with Argon2id). No default credentials exist in code.

## 5. Start Development Server
```bash
npm run dev
```
Open `http://localhost:3000` and verify:
- `/login` loads cleanly and rejects wrong credentials
- `/dashboard` loads after signing in
- `/api/health` returns `{"status":"ok","database":"connected",...}`

