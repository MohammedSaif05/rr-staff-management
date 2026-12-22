# Company Attendance & Salary Management System

Desktop-first internal web application for managing employee attendance, overtime, and monthly salary calculations in **QAR** (`Asia/Qatar`).

## Stack
- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript (strict)
- **Styling:** Tailwind CSS v4
- **Database:** Prisma Postgres (`prisma.io`)
- **ORM:** Prisma ORM 7.10.1 (`@prisma/adapter-pg`)
- **Auth:** Argon2id (`@node-rs/argon2`) + server-managed PostgreSQL sessions + HTTP-only cookies
- **Hosting Target:** Vercel *(see [docs/deployment.md](docs/deployment.md) for Vercel commercial-use licensing notes)*

## Quick Start
See [docs/local-setup.md](docs/local-setup.md) for full setup instructions.

```bash
npm install
Copy-Item .env.example .env   # then add fresh rotated Prisma Postgres URLs & AUTH_SECRET
npx prisma migrate dev --name init
npm run seed:admin
npm run dev
```

## Scripts
- `npm run dev` — start local dev server (`http://localhost:3000`)
- `npm run build` — generate Prisma Client & build production bundle
- `npm run typecheck` — run strict TypeScript check (`tsc --noEmit`)
- `npm test` — run Vitest unit tests
- `npm run seed:admin` — create initial `ADMIN` account interactively (no hardcoded credentials)
- `npm run prisma:migrate` — apply/create dev migrations using `DIRECT_URL`

## Important Disclaimers
- QAR currency support does **not** by itself constitute Qatar Labour Law or WPS compliance.
- Never commit `.env` files or paste database credentials into chat/logs.

