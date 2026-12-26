import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDatabaseUrl } from "@/lib/env";
import * as schema from "./schema";

let cachedDb: ReturnType<typeof drizzle<typeof schema>> | null = null;

/**
 * Optional PostgreSQL Drizzle client (Supabase Free Tier / Neon Free Tier).
 * Returns null when DATABASE_URL is not configured so the app seamlessly uses SandboxStore.
 */
export function isDatabaseConfigured(): boolean {
  return getDatabaseUrl() !== null;
}

export function getOptionalPostgresDb() {
  const url = getDatabaseUrl();
  if (!url) return null;
  if (!cachedDb) {
    const sql = postgres(url, { prepare: false, max: 5 });
    cachedDb = drizzle(sql, { schema });
  }
  return cachedDb;
}
