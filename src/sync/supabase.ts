import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import type { RemoteRecord } from './merge';
import { parseAuthCallback } from './oauth';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim();
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const syncConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const NATIVE_REDIRECT = 'com.payday.app://login-callback';
const DESKTOP_REDIRECT = 'payday://login-callback';

let client: SupabaseClient | null = null;
let clientPromise: Promise<SupabaseClient> | null = null;

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.paydayDesktop?.isElectron);
}

/** Where the identity provider should send the browser after sign-in. */
export function authRedirectUrl(): string {
  if (isNativePlatform()) return NATIVE_REDIRECT;
  if (isDesktopApp()) return DESKTOP_REDIRECT;
  if (typeof window === 'undefined') return NATIVE_REDIRECT;
  return `${window.location.origin}${window.location.pathname}`;
}

/** Loads the Supabase client on demand so offline builds stay lean. */
export async function getSupabase(): Promise<SupabaseClient | null> {
  if (!syncConfigured || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  if (client) return client;
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // The app handles the return leg itself so native deep links work.
          detectSessionInUrl: false,
          flowType: 'pkce',
        },
      });
      return client;
    });
  }
  return clientPromise;
}

export function friendlyAuthError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes('invalid login credentials')) return 'Email or password is incorrect.';
  if (text.includes('email not confirmed')) return 'Confirm your email address, then sign in.';
  if (text.includes('user already registered')) return 'That email already has an account. Sign in instead.';
  if (text.includes('password should be at least')) return 'Use a password with at least 6 characters.';
  if (text.includes('rate limit')) return 'Too many attempts. Wait a minute and try again.';
  if (text.includes('provider is not enabled'))
    return 'Google sign-in is not enabled for this project yet. Enable it in Supabase → Authentication → Providers.';
  if (text.includes('redirect_uri_mismatch') || text.includes('redirect uri'))
    return 'This redirect address is not allowed by the sign-in provider. Check the README setup steps.';
  if (text.includes('fetch') || text.includes('network')) return 'Could not reach the sync service. Check your connection.';
  return message;
}

export async function currentSession(): Promise<Session | null> {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function signInWithPassword(email: string, password: string): Promise<User> {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('Sync is not configured for this build.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendlyAuthError(error.message));
  if (!data.user) throw new Error('Sign-in did not return a user.');
  return data.user;
}

export async function signUpWithPassword(email: string, password: string): Promise<User> {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('Sync is not configured for this build.');
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw new Error(friendlyAuthError(error.message));
  if (!data.user) throw new Error('Sign-up did not return a user.');
  return data.user;
}

export async function signOut(): Promise<void> {
  const supabase = await getSupabase();
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (!error) return;
  // Offline or the auth server is unreachable: clearing the local session is
  // still required, otherwise the UI keeps showing a signed-in account.
  const fallback = await supabase.auth.signOut({ scope: 'local' });
  if (fallback.error) throw fallback.error;
}

/**
 * Permanently deletes the signed-in account and every synced record.
 * Requires the `delete_my_account` function from supabase/schema.sql.
 */
export async function deleteCloudAccount(): Promise<void> {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('Sync is not configured for this build.');
  const { error } = await supabase.rpc('delete_my_account');
  if (error) {
    const text = error.message.toLowerCase();
    if (text.includes('could not find the function') || text.includes('does not exist')) {
      throw new Error(
        'Account deletion is not enabled on the sync server yet. Run supabase/schema.sql, then try again.',
      );
    }
    throw new Error(friendlyAuthError(error.message));
  }
  try {
    await supabase.auth.signOut();
  } catch {
    /* The account is already gone; clearing the local session is enough. */
  }
}

export async function onAuthChange(
  callback: (session: Session | null) => void,
): Promise<() => void> {
  const supabase = await getSupabase();
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}

/**
 * Starts a Google sign-in. Returns the provider URL; the caller is responsible
 * for opening it (in-app tab, system browser, or the current window).
 */
export async function beginGoogleSignIn(): Promise<string> {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('Sync is not configured for this build.');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: authRedirectUrl(),
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw new Error(friendlyAuthError(error.message));
  if (!data.url) throw new Error('The sign-in provider did not return a URL.');
  return data.url;
}

/** Opens an auth URL the right way for the current shell. */
export async function openAuthUrl(url: string): Promise<void> {
  if (isNativePlatform()) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url, presentationStyle: 'popover' });
    return;
  }
  if (isDesktopApp()) {
    await window.paydayDesktop?.openExternal(url);
    return;
  }
  window.location.assign(url);
}

/**
 * Finishes an OAuth flow from the redirect URL. Returns the new session when
 * a code was redeemed, and `null` when the URL was not an auth callback.
 */
export async function completeAuthFromUrl(url: string): Promise<Session | null> {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { code, error, errorDescription } = parseAuthCallback(url);
  if (error) throw new Error(friendlyAuthError(errorDescription ?? error));
  if (!code) return null;
  const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw new Error(friendlyAuthError(exchangeError.message));
  return data.session;
}

interface RecordRow {
  kind: RemoteRecord['kind'];
  id: string;
  updated_at: string;
  deleted: boolean;
  data: unknown;
}

export async function pullRecords(userId: string): Promise<RemoteRecord[]> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('payday_records')
    .select('kind,id,updated_at,deleted,data')
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return (data as RecordRow[]).map((row) => ({
    kind: row.kind,
    id: row.id,
    updatedAt: row.updated_at,
    deleted: row.deleted,
    data: row.data,
  }));
}

export async function pushRecords(userId: string, records: RemoteRecord[]): Promise<void> {
  const supabase = await getSupabase();
  if (!supabase || records.length === 0) return;
  const rows = records.map((record) => ({
    user_id: userId,
    kind: record.kind,
    id: record.id,
    updated_at: record.updatedAt,
    deleted: record.deleted,
    data: record.deleted ? null : record.data,
  }));
  const chunkSize = 150;
  for (let index = 0; index < rows.length; index += chunkSize) {
    const chunk = rows.slice(index, index + chunkSize);
    const { error } = await supabase
      .from('payday_records')
      .upsert(chunk, { onConflict: 'user_id,kind,id' });
    if (error) throw new Error(error.message);
  }
}
