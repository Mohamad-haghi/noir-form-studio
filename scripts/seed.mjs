import { readFile } from "node:fs/promises";
import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be set before seeding.");
}

const seed = await readFile(
  new URL("../db/seeds/001_verified_business.sql", import.meta.url),
  "utf8",
);

const sql = postgres(connectionString, { max: 1, prepare: false });

try {
  await sql.unsafe(seed);
  process.stdout.write("Verified business seed applied successfully.\n");
} finally {
  await sql.end({ timeout: 5 });
}
