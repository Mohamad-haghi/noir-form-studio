import postgres, { type Sql } from "postgres";

let client: Sql | undefined;

function getPoolSize() {
  const configured = Number(process.env["DB_POOL_MAX"] ?? 5);
  if (!Number.isInteger(configured) || configured < 1 || configured > 20) {
    return 5;
  }
  return configured;
}

/**
 * Lazily create one PostgreSQL pool per Node server process.
 * DATABASE_URL is server-only and must never be exposed through VITE_* variables.
 */
export function getDatabase(): Sql {
  const connectionString = process.env["DATABASE_URL"];
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!client) {
    client = postgres(connectionString, {
      max: getPoolSize(),
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
    });
  }

  return client;
}

export async function closeDatabase() {
  if (!client) return;
  const activeClient = client;
  client = undefined;
  await activeClient.end({ timeout: 5 });
}
