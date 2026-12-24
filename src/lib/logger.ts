import { redactSensitiveObject } from './security/redactor';

type LogLevel = 'info' | 'warn' | 'error';

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value, (_key, val: unknown) =>
      typeof val === 'bigint' ? val.toString() : val,
    );
  } catch {
    return JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      message: 'Failed to serialize log payload',
    });
  }
}

function emit(
  level: LogLevel,
  message: string,
  context?: Readonly<Record<string, unknown>>,
): void {
  const safeContext = context ? redactSensitiveObject(context) : undefined;
  const payload = safeJsonStringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(safeContext ? { context: safeContext } : {}),
  });

  if (level === 'error') {
    console.error(payload);
  } else if (level === 'warn') {
    console.warn(payload);
  } else {
    process.stdout.write(`${payload}\n`);
  }
}

export const logger = {
  info(message: string, context?: Readonly<Record<string, unknown>>): void {
    emit('info', message, context);
  },
  warn(message: string, context?: Readonly<Record<string, unknown>>): void {
    emit('warn', message, context);
  },
  error(message: string, error: unknown, context?: Readonly<Record<string, unknown>>): void {
    const errorInfo =
      error instanceof Error
        ? { errorName: error.name, errorMessage: error.message }
        : { errorMessage: String(error) };
    emit('error', message, { ...context, ...errorInfo });
  },
};
