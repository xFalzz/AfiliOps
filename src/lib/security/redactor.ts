import { createHmac } from 'node:crypto';
import { getAppMode } from '@/lib/env';

const SENSITIVE_KEY_PATTERN =
  /(secret|password|token|api[-_]?key|authorization|service[-_]?role|bank|rekening|phone|email|nik)/i;

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_PATTERN = /(?:\+62|62|0)[\s-]?8[1-9](?:[\s-]?\d){6,11}/g;
const NIK_PATTERN = /\b\d{16}\b/g;
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const MAX_REDACTION_DEPTH = 12;

export function redactPiiText(input: string): string {
  return input
    .replace(BEARER_PATTERN, 'Bearer [REDACTED_TOKEN]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(PHONE_PATTERN, '[REDACTED_PHONE]')
    .replace(NIK_PATTERN, '[REDACTED_NIK]');
}

export function hashIdentifier(value: string, purpose = 'afiliops-uupdp'): string {
  const configuredPepper = process.env.PII_HASH_PEPPER?.trim();
  if (!configuredPepper && getAppMode() === 'production') {
    throw new Error('PII_HASH_PEPPER wajib dikonfigurasi pada APP_MODE=production.');
  }
  const key = configuredPepper && configuredPepper.length > 0 ? configuredPepper : 'sandbox-dev-pepper';
  return createHmac('sha256', key)
    .update(`${purpose}:${value.trim().toLowerCase()}`)
    .digest('hex');
}

function redactValue(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (depth > MAX_REDACTION_DEPTH) return '[MAX_DEPTH]';
  if (typeof value === 'string') return redactPiiText(value);
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (value === null || typeof value !== 'object') return value;

  if (seen.has(value)) return '[CIRCULAR]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, seen, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Readonly<Record<string, unknown>>)) {
    out[key] = SENSITIVE_KEY_PATTERN.test(key)
      ? '[REDACTED]'
      : redactValue(item, seen, depth + 1);
  }
  return out;
}

export function redactSensitiveObject(
  input: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return redactValue(input, new WeakSet<object>(), 0) as Record<string, unknown>;
}
