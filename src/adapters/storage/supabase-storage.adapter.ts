import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  assertSafeStorageKey,
  type StorageAdapter,
  type StorageUploadInput,
  type StorageUploadResult,
} from './storage.adapter';

export class SupabaseStorageAdapter implements StorageAdapter {
  private readonly client: SupabaseClient;

  constructor(supabaseUrl: string, serviceRoleKey: string) {
    this.client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async upload(input: StorageUploadInput): Promise<StorageUploadResult> {
    assertSafeStorageKey(input.bucket, input.path);
    const body = Buffer.from(
      input.bytes.buffer,
      input.bytes.byteOffset,
      input.bytes.byteLength,
    );
    const { error } = await this.client.storage.from(input.bucket).upload(input.path, body, {
      contentType: input.contentType,
      upsert: false,
    });

    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }

    return { bucket: input.bucket, path: input.path };
  }

  async download(bucket: string, path: string): Promise<Uint8Array | null> {
    assertSafeStorageKey(bucket, path);
    const { data, error } = await this.client.storage.from(bucket).download(path);
    if (error || !data) {
      return null;
    }
    return new Uint8Array(await data.arrayBuffer());
  }

  async remove(bucket: string, path: string): Promise<void> {
    assertSafeStorageKey(bucket, path);
    const { error } = await this.client.storage.from(bucket).remove([path]);
    if (error) {
      throw new Error(`Supabase Storage remove failed: ${error.message}`);
    }
  }
}
