import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { logger } from './logger';

export interface FieldErrorDetail {
  readonly field: string;
  readonly message: string;
  readonly code: string;
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: readonly FieldErrorDetail[];

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: readonly FieldErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export class UniqueConstraintError extends Error {
  public readonly code = '23505';
  public readonly constraint: string;

  constructor(constraint: string, message: string) {
    super(message);
    this.name = 'UniqueConstraintError';
    this.constraint = constraint;
    Object.setPrototypeOf(this, UniqueConstraintError.prototype);
  }
}

export function isPgUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth++) {
    if ('code' in current && (current as { code?: unknown }).code === '23505') {
      return true;
    }
    current = 'cause' in current ? (current as { cause?: unknown }).cause : null;
  }
  return false;
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  details?: readonly FieldErrorDetail[],
  extraHeaders?: Readonly<Record<string, string>>,
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details && details.length > 0 ? { details } : {}),
      },
    },
    {
      status,
      headers: {
        'Cache-Control': 'no-store',
        ...(extraHeaders ?? {}),
      },
    },
  );
}

export function handleApiError(
  error: unknown,
  context?: { readonly route?: string },
): NextResponse {
  if (error instanceof ApiError) {
    const extraHeaders = error.statusCode === 429 ? { 'Retry-After': '60' } : undefined;
    return jsonError(error.statusCode, error.code, error.message, error.details, extraHeaders);
  }

  if (error instanceof ZodError) {
    const details: FieldErrorDetail[] = error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
      code: issue.code,
    }));
    return jsonError(400, 'validation_error', 'Validasi input gagal.', details);
  }

  if (error instanceof SyntaxError) {
    return jsonError(400, 'invalid_json', 'Format JSON request tidak valid.');
  }

  if (isPgUniqueViolation(error)) {
    return jsonError(409, 'conflict', 'Data duplikat melanggar batas keunikan atau idempotensi.');
  }

  logger.error('Unhandled API error', error, { route: context?.route });
  return jsonError(500, 'internal_error', 'Terjadi kesalahan internal pada server.');
}
