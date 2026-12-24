import { createHash } from 'node:crypto';
import { ALLOWED_MP4_BRANDS, MAX_VIDEO_BYTES } from '../constants';

export interface Mp4ValidationInput {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  readonly fileName: string;
  readonly reportedSize: number;
}

export interface ValidatedMp4File {
  readonly sizeBytes: number;
  readonly majorBrand: string;
  readonly sha256: string;
  readonly mimeType: 'video/mp4';
}

export interface Mp4ValidationError {
  readonly code:
    | 'empty_file'
    | 'file_too_large'
    | 'invalid_mime_type'
    | 'invalid_extension'
    | 'invalid_mp4_signature'
    | 'unsupported_mp4_brand';
  readonly message: string;
}

export type Mp4ValidationResult =
  | { readonly ok: true; readonly value: ValidatedMp4File }
  | { readonly ok: false; readonly error: Mp4ValidationError };

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    const code = bytes[start + i];
    if (code === undefined) return '';
    out += String.fromCharCode(code);
  }
  return out;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  const b0 = bytes[offset] ?? 0;
  const b1 = bytes[offset + 1] ?? 0;
  const b2 = bytes[offset + 2] ?? 0;
  const b3 = bytes[offset + 3] ?? 0;
  return ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
}

export function validateMp4Upload(input: Mp4ValidationInput): Mp4ValidationResult {
  const effectiveSize = Math.max(input.reportedSize, input.bytes.byteLength);

  if (input.reportedSize <= 0 || input.bytes.byteLength === 0) {
    return {
      ok: false,
      error: { code: 'empty_file', message: 'File video tidak boleh kosong.' },
    };
  }

  if (effectiveSize > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      error: {
        code: 'file_too_large',
        message: 'Ukuran video melebihi batas maksimal 12 MB.',
      },
    };
  }

  if (input.mimeType.trim().toLowerCase() !== 'video/mp4') {
    return {
      ok: false,
      error: {
        code: 'invalid_mime_type',
        message: 'Format MIME tidak valid. Hanya video/mp4 yang diterima.',
      },
    };
  }

  if (!input.fileName.trim().toLowerCase().endsWith('.mp4')) {
    return {
      ok: false,
      error: { code: 'invalid_extension', message: 'Ekstensi file wajib .mp4.' },
    };
  }

  if (input.bytes.byteLength < 16) {
    return {
      ok: false,
      error: {
        code: 'invalid_mp4_signature',
        message: 'Header biner MP4 tidak lengkap atau rusak.',
      },
    };
  }

  const ftypBoxSize = readUint32BE(input.bytes, 0);
  if (ftypBoxSize < 16 || ftypBoxSize > input.bytes.byteLength) {
    return {
      ok: false,
      error: {
        code: 'invalid_mp4_signature',
        message: 'Ukuran box header ftyp MP4 tidak valid.',
      },
    };
  }

  const boxType = readAscii(input.bytes, 4, 4);
  if (boxType !== 'ftyp') {
    return {
      ok: false,
      error: {
        code: 'invalid_mp4_signature',
        message: 'Signature biner file bukan container MP4 (ISO BMFF ftyp) yang valid.',
      },
    };
  }

  const majorBrand = readAscii(input.bytes, 8, 4);
  if (!ALLOWED_MP4_BRANDS.has(majorBrand)) {
    return {
      ok: false,
      error: {
        code: 'unsupported_mp4_brand',
        message: 'Brand container MP4 tidak didukung.',
      },
    };
  }

  const sha256 = createHash('sha256').update(input.bytes).digest('hex');

  return {
    ok: true,
    value: {
      sizeBytes: input.bytes.byteLength,
      majorBrand,
      sha256,
      mimeType: 'video/mp4',
    },
  };
}
