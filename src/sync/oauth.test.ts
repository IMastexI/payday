import { describe, expect, it } from 'vitest';
import { isAuthCallback, parseAuthCallback, stripAuthParams } from './oauth';

describe('parseAuthCallback', () => {
  it('reads a code from a normal https redirect', () => {
    expect(parseAuthCallback('https://example.com/app/?code=abc123&state=x')).toEqual({
      code: 'abc123',
      error: null,
      errorDescription: null,
    });
  });

  it('reads a code from the Android app scheme', () => {
    expect(parseAuthCallback('com.payday.app://login-callback?code=xyz')).toMatchObject({
      code: 'xyz',
    });
  });

  it('reads a code from the desktop scheme', () => {
    expect(parseAuthCallback('payday://login-callback?code=desk')).toMatchObject({
      code: 'desk',
    });
  });

  it('surfaces provider errors', () => {
    expect(
      parseAuthCallback(
        'https://example.com/?error=access_denied&error_description=User%20cancelled',
      ),
    ).toEqual({
      code: null,
      error: 'access_denied',
      errorDescription: 'User cancelled',
    });
  });

  it('ignores URLs that are not callbacks', () => {
    expect(isAuthCallback('https://example.com/')).toBe(false);
    expect(parseAuthCallback('not a url')).toEqual({
      code: null,
      error: null,
      errorDescription: null,
    });
  });
});

describe('stripAuthParams', () => {
  it('removes the code but keeps unrelated query values', () => {
    expect(stripAuthParams('https://example.com/?code=abc&tab=pay')).toBe(
      'https://example.com/?tab=pay',
    );
  });

  it('clears an implicit-flow hash', () => {
    expect(stripAuthParams('https://example.com/#access_token=abc&state=1')).toBe(
      'https://example.com/',
    );
  });
});
