import { describe, expect, it } from 'vitest';
import { MAX_VIDEO_BYTES } from '@/lib/constants';
import { validateMp4Upload } from '@/lib/security/mp4-validator';
import { createPngBuffer, createValidMp4Buffer } from '../helpers/mp4-fixtures';

describe('MP4 Upload Validator (Security + Contract)', () => {
  it('accepts valid ISO BMFF MP4 buffer with video/mp4 MIME and .mp4 filename', () => {
    const bytes = createValidMp4Buffer('mp42', 64);
    const result = validateMp4Upload({
      bytes,
      mimeType: 'video/mp4',
      fileName: 'draft-skincare.mp4',
      reportedSize: bytes.byteLength,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.majorBrand).toBe('mp42');
      expect(result.value.sizeBytes).toBe(bytes.byteLength);
      expect(result.value.sha256).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it('rejects files larger than 12 MB (12 * 1024 * 1024 bytes)', () => {
    const bytes = createValidMp4Buffer('isom', 16);
    const result = validateMp4Upload({
      bytes,
      mimeType: 'video/mp4',
      fileName: 'too-big.mp4',
      reportedSize: MAX_VIDEO_BYTES + 1,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('file_too_large');
    }
  });

  it('rejects empty 0-byte uploads', () => {
    const result = validateMp4Upload({
      bytes: new Uint8Array(0),
      mimeType: 'video/mp4',
      fileName: 'empty.mp4',
      reportedSize: 0,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('empty_file');
    }
  });

  it('rejects non-video/mp4 MIME types', () => {
    const bytes = createValidMp4Buffer('isom', 16);
    const result = validateMp4Upload({
      bytes,
      mimeType: 'video/quicktime',
      fileName: 'clip.mp4',
      reportedSize: bytes.byteLength,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('invalid_mime_type');
    }
  });

  it('rejects non-.mp4 filename extensions even with spoofed MIME', () => {
    const bytes = createValidMp4Buffer('isom', 16);
    const result = validateMp4Upload({
      bytes,
      mimeType: 'video/mp4',
      fileName: 'clip.mov',
      reportedSize: bytes.byteLength,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('invalid_extension');
    }
  });

  it('rejects spoofed PNG bytes renamed to .mp4 with video/mp4 MIME', () => {
    const png = createPngBuffer();
    const result = validateMp4Upload({
      bytes: png,
      mimeType: 'video/mp4',
      fileName: 'spoofed.mp4',
      reportedSize: png.byteLength,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('invalid_mp4_signature');
    }
  });

  it('rejects unknown ftyp major brands', () => {
    const weird = createValidMp4Buffer('FAKE', 16);
    const result = validateMp4Upload({
      bytes: weird,
      mimeType: 'video/mp4',
      fileName: 'weird.mp4',
      reportedSize: weird.byteLength,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('unsupported_mp4_brand');
    }
  });
});
