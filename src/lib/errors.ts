import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export interface FieldError {
  readonly field: string;
  readonly reason: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: readonly FieldError[];
  readonly retryAfterSec?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    opts?: { fieldErrors?: readonly FieldError[]; retryAfterSec?: number },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = opts?.fieldErrors;
    this.retryAfterSec = opts?.retryAfterSec;
  }
}

export function handleApiError(error: unknown): NextResponse {
  const requestId = `req_${randomUUID().slice(0, 12)}`;

  if (error instanceof ApiError) {
    const headers: Record<string, string> = { "Cache-Control": "no-store" };
    if (error.retryAfterSec !== undefined) {
      headers["Retry-After"] = String(error.retryAfterSec);
    }
    return NextResponse.json(
      {
        code: error.code,
        message: error.message,
        requestId,
        ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
      },
      { status: error.status, headers },
    );
  }

  if (error instanceof ZodError) {
    const fieldErrors: FieldError[] = error.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      reason: issue.message,
    }));
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Payload permintaan tidak valid. Periksa rincian fieldErrors.",
        requestId,
        fieldErrors,
      },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      code: "INTERNAL_ERROR",
      message: "Terjadi gangguan internal saat memproses permintaan.",
      requestId,
    },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
