/**
 * Small, dependency-free helpers for parsing OAuth redirects. Kept separate
 * from the Supabase client so they can be unit tested in a plain Node process.
 */

export interface AuthCallback {
  code: string | null;
  error: string | null;
  errorDescription: string | null;
}

/** Reads the `code` / `error` values from a web, `payday:` or app-scheme URL. */
export function parseAuthCallback(url: string): AuthCallback {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { code: null, error: null, errorDescription: null };
  }

  const query = parsed.searchParams;
  const hash =
    parsed.hash && parsed.hash.length > 1
      ? new URLSearchParams(parsed.hash.replace(/^#/, ''))
      : null;

  const read = (key: string): string | null =>
    query.get(key)?.trim() || hash?.get(key)?.trim() || null;

  return {
    code: read('code'),
    error: read('error'),
    errorDescription: read('error_description') ?? read('errorDescription'),
  };
}

/** True when the URL looks like the return leg of an OAuth flow. */
export function isAuthCallback(url: string): boolean {
  const parsed = parseAuthCallback(url);
  return Boolean(parsed.code || parsed.error);
}

/**
 * Removes the OAuth query/hash from the address bar after the web flow
 * completes so a refresh does not try to redeem the same code again.
 */
export function stripAuthParams(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of ['code', 'error', 'error_description', 'state']) {
      parsed.searchParams.delete(key);
    }
    if (parsed.hash.includes('access_token') || parsed.hash.includes('error')) {
      parsed.hash = '';
    }
    return parsed.toString();
  } catch {
    return url;
  }
}
