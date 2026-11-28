import { useAppStore } from '../store/useAppStore';
import { applyRemote, type LocalSnapshot } from './merge';
import { isAuthCallback, stripAuthParams } from './oauth';
import {
  beginGoogleSignIn,
  completeAuthFromUrl,
  currentSession,
  deleteCloudAccount,
  getSupabase,
  isDesktopApp,
  isNativePlatform,
  onAuthChange,
  openAuthUrl,
  pullRecords,
  pushRecords,
  signInWithPassword,
  signOut as supabaseSignOut,
  signUpWithPassword,
  syncConfigured,
} from './supabase';

let started = false;
let syncing = false;
let applying = false;
let currentUserId: string | null = null;
let pushTimer: number | undefined;

function snapshot(): LocalSnapshot {
  const state = useAppStore.getState();
  return {
    jobs: state.jobs,
    shifts: state.shifts,
    holidays: state.holidays,
    templates: state.templates,
    payments: state.payments,
    savingsPots: state.savingsPots,
    settings: state.settings,
    tombstones: state.tombstones,
  };
}

function setState(patch: {
  status?: 'local' | 'syncing' | 'synced' | 'error';
  email?: string | null;
  error?: string | null;
}) {
  useAppStore.getState().setSyncState(patch);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Sync failed. Check your connection and try again.';
}

export async function syncNow(): Promise<void> {
  if (syncing) return;
  const supabase = await getSupabase();
  if (!supabase) {
    setState({ status: 'local', email: null });
    return;
  }

  syncing = true;
  try {
    const session = await currentSession();
    if (!session?.user) {
      currentUserId = null;
      setState({ status: 'local', email: null, error: null });
      return;
    }

    currentUserId = session.user.id;
    setState({ status: 'syncing', email: session.user.email ?? null, error: null });

    const remote = await pullRecords(session.user.id);
    const merged = applyRemote(snapshot(), remote);
    await pushRecords(session.user.id, merged.records);

    if (merged.changed > 0) {
      applying = true;
      useAppStore.getState().replaceSyncData(merged.data);
      applying = false;
    }
    useAppStore.getState().setLastSyncedAt(new Date().toISOString());
    setState({ status: 'synced', error: null });
  } catch (error) {
    setState({ status: 'error', error: errorMessage(error) });
  } finally {
    applying = false;
    syncing = false;
  }
}

function schedulePush() {
  if (!currentUserId) return;
  if (typeof window === 'undefined') return;
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => {
    pushTimer = undefined;
    void syncNow();
  }, 1200);
}

export async function signIn(email: string, password: string): Promise<void> {
  try {
    const user = await signInWithPassword(email, password);
    setState({ email: user.email ?? null, error: null });
    await syncNow();
  } catch (error) {
    setState({ status: 'error', error: errorMessage(error) });
    throw error;
  }
}

export async function signUp(email: string, password: string): Promise<void> {
  try {
    const user = await signUpWithPassword(email, password);
    setState({ email: user.email ?? null, error: null });
    await syncNow();
  } catch (error) {
    setState({ status: 'error', error: errorMessage(error) });
    throw error;
  }
}

export async function signInWithGoogle(): Promise<void> {
  setState({ status: 'syncing', error: null });
  try {
    const url = await beginGoogleSignIn();
    await openAuthUrl(url);
    // On the web the page navigates away and the callback is handled on load.
  } catch (error) {
    setState({ status: 'error', error: errorMessage(error) });
    throw error;
  }
}

export async function signOut(): Promise<void> {
  await supabaseSignOut();
  currentUserId = null;
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = undefined;
  setState({ status: 'local', email: null, error: null });
}

/** Deletes the cloud account (and its synced rows) for the signed-in user. */
export async function deleteAccount(): Promise<void> {
  await deleteCloudAccount();
  currentUserId = null;
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = undefined;
  setState({ status: 'local', email: null, error: null });
}

/**
 * Redeems an OAuth callback URL. Returns `true` when the URL was a callback,
 * even if it failed, so callers can stop showing a loading state.
 */
export async function handleAuthRedirect(url: string): Promise<boolean> {
  if (!isAuthCallback(url)) return false;
  const supabase = await getSupabase();
  if (!supabase) return false;

  setState({ status: 'syncing', error: null });
  try {
    const session = await completeAuthFromUrl(url);
    if (isNativePlatform()) {
      try {
        const { Browser } = await import('@capacitor/browser');
        await Browser.close();
      } catch {
        /* The tab may already be closed. */
      }
    }
    if (session?.user) {
      currentUserId = session.user.id;
      setState({ status: 'synced', email: session.user.email ?? null, error: null });
      if (typeof window !== 'undefined' && !isNativePlatform() && !isDesktopApp()) {
        window.history.replaceState({}, '', stripAuthParams(window.location.href));
      }
      await syncNow();
    } else {
      setState({ status: 'local', error: null });
    }
  } catch (error) {
    setState({ status: 'error', error: errorMessage(error) });
  }
  return true;
}

async function watchNativeDeepLinks(): Promise<void> {
  try {
    const { App: CapacitorApp } = await import('@capacitor/app');
    const launch = await CapacitorApp.getLaunchUrl();
    if (launch?.url) await handleAuthRedirect(launch.url);
    await CapacitorApp.addListener('appUrlOpen', (event) => {
      void handleAuthRedirect(event.url);
    });
  } catch {
    /* Deep links are an enhancement; the rest of the app still works. */
  }
}

/** Wires auth, deep links, focus/online refreshes and debounced pushes. */
export function startSync(): void {
  if (started) return;
  started = true;

  if (!syncConfigured) {
    setState({ status: 'local', email: null });
    return;
  }

  void (async () => {
    try {
      if (typeof window !== 'undefined' && isAuthCallback(window.location.href)) {
        await handleAuthRedirect(window.location.href);
      }
      if (isNativePlatform()) await watchNativeDeepLinks();
      if (isDesktopApp()) {
        window.paydayDesktop?.onDeepLink((url) => {
          void handleAuthRedirect(url);
        });
      }

      const session = await currentSession();
      if (session?.user) {
        currentUserId = session.user.id;
        setState({ status: 'synced', email: session.user.email ?? null, error: null });
        await syncNow();
      }
    } catch (error) {
      setState({ status: 'error', error: errorMessage(error) });
    }
  })();

  void onAuthChange((session) => {
    currentUserId = session?.user?.id ?? null;
    if (session?.user) {
      setState({ email: session.user.email ?? null, error: null });
      void syncNow();
    } else if (!session) {
      setState({ status: 'local', email: null });
    }
  });

  useAppStore.subscribe((state, previous) => {
    if (applying || syncing) return;
    const changed =
      state.jobs !== previous.jobs ||
      state.shifts !== previous.shifts ||
      state.holidays !== previous.holidays ||
      state.templates !== previous.templates ||
      state.payments !== previous.payments ||
      state.savingsPots !== previous.savingsPots ||
      state.settings !== previous.settings;
    if (changed) schedulePush();
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => void syncNow());
    window.addEventListener('focus', () => void syncNow());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void syncNow();
    });
  }
}

export { syncConfigured };
