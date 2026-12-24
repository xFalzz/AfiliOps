import { getDb } from '@/db/client';
import { createDrizzleRepositories } from '@/db/repositories/drizzle';
import { createInMemoryRepositories } from '@/db/repositories/in-memory';
import type { RepositoryBundle } from '@/db/repositories/interfaces';
import type { StorageAdapter } from '@/adapters/storage/storage.adapter';
import { InMemoryStorageAdapter } from '@/adapters/storage/in-memory-storage.adapter';
import { SupabaseStorageAdapter } from '@/adapters/storage/supabase-storage.adapter';
import {
  createVideoInspector,
  type VideoInspectorAdapter,
} from '@/adapters/ai/video-inspector.adapter';
import { getAppMode, getStorageEnv } from '@/lib/env';

export interface AppContainer {
  readonly repos: RepositoryBundle;
  readonly storage: StorageAdapter;
  readonly videoInspector: VideoInspectorAdapter;
}

let cachedContainer: AppContainer | null = null;

function buildDefaultContainer(): AppContainer {
  const mode = getAppMode();
  const db = getDb();
  if (db === null && mode === 'production') {
    throw new Error('DATABASE_URL wajib dikonfigurasi pada APP_MODE=production.');
  }
  const repos = db !== null ? createDrizzleRepositories(db) : createInMemoryRepositories();

  const storageEnv = getStorageEnv();
  const hasSupabaseStorage =
    storageEnv.supabaseUrl !== null && storageEnv.supabaseServiceRoleKey !== null;
  if (!hasSupabaseStorage && mode === 'production') {
    throw new Error(
      'SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib dikonfigurasi pada APP_MODE=production.',
    );
  }
  const storage: StorageAdapter = hasSupabaseStorage
    ? new SupabaseStorageAdapter(storageEnv.supabaseUrl!, storageEnv.supabaseServiceRoleKey!)
    : new InMemoryStorageAdapter();

  const videoInspector = createVideoInspector();
  return { repos, storage, videoInspector };
}

export function getContainer(): AppContainer {
  if (cachedContainer === null) {
    cachedContainer = buildDefaultContainer();
  }
  return cachedContainer;
}

export function setContainerForTests(container: AppContainer): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('setContainerForTests hanya diperbolehkan pada lingkungan test.');
  }
  cachedContainer = container;
}

export function resetContainerForTests(): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('resetContainerForTests hanya diperbolehkan pada lingkungan test.');
  }
  cachedContainer = null;
}
