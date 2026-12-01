import { defineConfig, env } from "prisma/config";

// Command-aware environment handling:
// - Migration / DB commands require DIRECT_URL and fail closed if absent.
// - Client generation commands do not require database connectivity.
const isMigrationCommand = process.argv.some((arg) =>
  arg.startsWith("migrate") || arg.startsWith("db") || arg === "introspect"
);

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: isMigrationCommand
    ? {
        // Direct compute connection for Prisma migration engine; never uses pooled DATABASE_URL
        url: env("DIRECT_URL"),
      }
    : process.env["DIRECT_URL"]
    ? {
        url: env("DIRECT_URL"),
      }
    : undefined,
});
