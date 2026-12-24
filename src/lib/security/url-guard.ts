const ALLOWED_LOOPBACK_HOSTS: ReadonlySet<string> = new Set([
  '127.0.0.1',
  'localhost',
  '[::1]',
]);

export function parseSafeLoopbackHttpUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || rawUrl.trim() === '') {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:') {
    return null;
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_LOOPBACK_HOSTS.has(host)) {
    return null;
  }

  if (parsed.port !== '') {
    const portNum = Number.parseInt(parsed.port, 10);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return null;
    }
  }

  return `${parsed.protocol}//${parsed.host}`;
}
