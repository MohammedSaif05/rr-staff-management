import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prefer DIRECT_URL for Prisma CLI migrations/introspection (bypasses pooler).
// Falls back to DATABASE_URL when DIRECT_URL is unset.
// Leaving it undefined allows `prisma generate` to run before `.env` is populated;
// migrate/introspect commands will prompt/error cleanly if no URL is configured.
const cliDatabaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  ...(cliDatabaseUrl
    ? {
        datasource: {
          url: cliDatabaseUrl,
        },
      }
    : {}),
});
