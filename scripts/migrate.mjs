import { readFile } from "node:fs/promises";
import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be set before running migrations.");
}

const migration = await readFile(
  new URL("../db/migrations/001_initial_booking_schema.sql", import.meta.url),
  "utf8",
);

const sql = postgres(connectionString, { max: 1, prepare: false });

try {
  await sql.unsafe(migration);
  process.stdout.write("Database migration applied successfully.\n");
} finally {
  await sql.end({ timeout: 5 });
}
