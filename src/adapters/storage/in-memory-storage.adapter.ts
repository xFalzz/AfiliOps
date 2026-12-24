import {
  assertSafeStorageKey,
  type StorageAdapter,
  type StorageUploadInput,
  type StorageUploadResult,
} from './storage.adapter';

const MAX_IN_MEMORY_OBJECTS = 64;

export class InMemoryStorageAdapter implements StorageAdapter {
  private readonly store = new Map<string, Uint8Array>();

  private keyOf(bucket: string, path: string): string {
    assertSafeStorageKey(bucket, path);
    return `${bucket}/${path}`;
  }

  async upload(input: StorageUploadInput): Promise<StorageUploadResult> {
    const key = this.keyOf(input.bucket, input.path);
    if (this.store.size >= MAX_IN_MEMORY_OBJECTS && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, new Uint8Array(input.bytes));
    return { bucket: input.bucket, path: input.path };
  }

  async download(bucket: string, path: string): Promise<Uint8Array | null> {
    const bytes = this.store.get(this.keyOf(bucket, path));
    return bytes ? new Uint8Array(bytes) : null;
  }

  async remove(bucket: string, path: string): Promise<void> {
    this.store.delete(this.keyOf(bucket, path));
  }

  has(path: string, bucket = 'submissions'): boolean {
    return this.store.has(`${bucket}/${path}`);
  }

  size(): number {
    return this.store.size;
  }
}
