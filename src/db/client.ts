import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDatabaseUrl } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import * as schema from "./schema";

export type AfiliOpsDb = ReturnType<typeof drizzle<typeof schema>>;

declare global {
  var __afiliopsPgDb: AfiliOpsDb | undefined;
}

export function isDatabaseConfigured(): boolean {
  return getDatabaseUrl() !== null;
}

export function getOptionalPostgresDb(): AfiliOpsDb | null {
  const url = getDatabaseUrl();
  if (!url) return null;
  if (!globalThis.__afiliopsPgDb) {
    const sql = postgres(url, {
      prepare: false,
      max: 8,
      idle_timeout: 20,
      connect_timeout: 10,
    });
    globalThis.__afiliopsPgDb = drizzle(sql, { schema });
  }
  return globalThis.__afiliopsPgDb;
}

export function getPostgresDb(): AfiliOpsDb {
  const db = getOptionalPostgresDb();
  if (!db) {
    throw new ApiError(
      503,
      "DATABASE_NOT_CONFIGURED",
      "DATABASE_URL belum dikonfigurasi. Koneksi PostgreSQL Supabase wajib aktif untuk mode realtime.",
    );
  }
  return db;
}
