import { readFile } from "node:fs/promises";
import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be set before running migrations.");
}

const migrationFiles = [
  "../db/migrations/001_initial_booking_schema.sql",
  "../db/migrations/002_admin_auth_schema.sql",
  "../db/migrations/003_admin_mfa_schema.sql",
  "../db/migrations/004_admin_barber_scope.sql",
  "../db/migrations/005_shared_barber_operator_account.sql",
];

const sql = postgres(connectionString, { max: 1, prepare: false });

try {
  for (const file of migrationFiles) {
    const version = file.split("/").at(-1).replace(/\.sql$/, "");
    const [migrationTable] = await sql`
      SELECT to_regclass('public.schema_migrations') AS table_name
    `;
    if (migrationTable?.table_name) {
      const [applied] = await sql`
        SELECT version FROM schema_migrations WHERE version = ${version} LIMIT 1
      `;
      if (applied) {
        process.stdout.write(`Skipped already-applied ${version}.\n`);
        continue;
      }
    }
    const migration = await readFile(new URL(file, import.meta.url), "utf8");
    await sql.unsafe(migration);
    process.stdout.write(`Applied ${version}.\n`);
  }
} finally {
  await sql.end({ timeout: 5 });
}
