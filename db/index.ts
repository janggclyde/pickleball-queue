import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

declare global {
  var __pbPool: Pool | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Add your Supabase PostgreSQL connection string to .env.",
    );
  }
  return new Pool({
    connectionString,
    ssl:
      connectionString.includes("localhost") ||
      connectionString.includes("127.0.0.1")
        ? undefined
        : { rejectUnauthorized: false },
    max: 10,
  });
}

export function getPool(): Pool {
  if (!globalThis.__pbPool) {
    globalThis.__pbPool = createPool();
  }
  return globalThis.__pbPool;
}

export function getDb() {
  return drizzle(getPool(), { schema });
}
