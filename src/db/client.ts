import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { getAppMode, getDatabaseUrl } from '@/lib/env';

export type AfiliOpsDb = PostgresJsDatabase<typeof schema>;

let cachedDb: AfiliOpsDb | null = null;

function isLoopbackDatabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]'
    );
  } catch {
    return false;
  }
}

export function getDb(): AfiliOpsDb | null {
  if (cachedDb !== null) {
    return cachedDb;
  }
  const url = getDatabaseUrl();
  if (url === null) {
    return null;
  }
  const requireSsl = getAppMode() === 'production' && !isLoopbackDatabaseUrl(url);
  const client = postgres(url, {
    prepare: false,
    max: 10,
    ...(requireSsl ? { ssl: 'require' } : {}),
  });
  cachedDb = drizzle(client, { schema });
  return cachedDb;
}
