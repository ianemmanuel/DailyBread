import "dotenv/config"
import { defineConfig, env } from "prisma/config"

// Prisma is a CLIENT here: no migrations. The schema is owned by ../../../backend
// (Atlas, ADR-0006); `pnpm db:check` diffs schema.prisma against DATABASE_URL.
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
})
