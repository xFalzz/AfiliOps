const FORMULA_PREFIX_PATTERN = /^\s*[=+\-@\t\r\x0b\x0c|]/;

export function sanitizeCsvCell(raw: string): string {
  const normalized = raw.replace(/\r\n|\r|\n/g, ' ');
  if (FORMULA_PREFIX_PATTERN.test(normalized)) {
    return `'${normalized}`;
  }
  return normalized;
}

export function escapeCsvField(raw: string): string {
  const safe = sanitizeCsvCell(raw);
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
