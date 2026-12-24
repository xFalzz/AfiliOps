export interface StorageUploadInput {
  readonly bucket: string;
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly contentType: 'video/mp4';
}

export interface StorageUploadResult {
  readonly bucket: string;
  readonly path: string;
}

export interface StorageAdapter {
  upload(input: StorageUploadInput): Promise<StorageUploadResult>;
  download(bucket: string, path: string): Promise<Uint8Array | null>;
  remove(bucket: string, path: string): Promise<void>;
}

export function assertSafeStorageKey(bucket: string, objectPath: string): void {
  if (!/^[a-z0-9][a-z0-9-_]{1,62}$/i.test(bucket)) {
    throw new Error('Invalid storage bucket name.');
  }
  if (
    objectPath.trim() === '' ||
    objectPath.startsWith('/') ||
    objectPath.includes('..') ||
    objectPath.includes('\\')
  ) {
    throw new Error('Unsafe storage object path rejected.');
  }
}
