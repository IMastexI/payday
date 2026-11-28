import { useEffect, useState, type FormEvent } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Cloud, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
  syncConfigured,
  syncNow,
} from '../sync/engine';
import { Badge, Button, Field } from './ui';
import { Section } from './Section';
import { cn } from '../lib/cn';

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="17" height="17" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function statusText(status: string, email: string | null): string {
  if (status === 'syncing') return email ? 'Syncing changes…' : 'Waiting for sign-in…';
  if (status === 'synced') return email ? `Signed in as ${email}` : 'Synced';
  if (status === 'error') return 'Sync needs attention';
  return email ? `Signed in as ${email}` : 'This device only';
}

export function AccountSection() {
  const syncStatus = useAppStore((state) => state.syncStatus);
  const syncEmail = useAppStore((state) => state.syncEmail);
  const syncError = useAppStore((state) => state.syncError);
  const lastSyncedAt = useAppStore((state) => state.lastSyncedAt);
  const pushToast = useAppStore((state) => state.pushToast);

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const [showEmail, setShowEmail] = useState(false);

  useEffect(() => {
    setLocalError(syncError ?? '');
  }, [syncError]);

  const signedIn = Boolean(syncEmail);

  const run = async (action: () => Promise<void>, success: string) => {
    setBusy(true);
    setLocalError('');
    try {
      await action();
      pushToast({ message: success });
      setPassword('');
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const onGoogle = () =>
    run(
      () => signInWithGoogle(),
      'Finish signing in with Google, then come back.',
    );

  const onEmail = (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || password.length < 6) {
      setLocalError('Enter your email and a password of at least 6 characters.');
      return;
    }
    void run(
      () =>
        mode === 'signup'
          ? signUp(email.trim(), password)
          : signIn(email.trim(), password),
      mode === 'signup' ? 'Account created.' : 'Signed in.',
    );
  };

  if (!syncConfigured) {
    return (
      <Section
        icon={<Cloud size={17} />}
        title="Account & sync"
        description="Optional sync across devices."
      >
        <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-muted/40" />
            <span className="text-sm font-medium text-ink">Offline on this device</span>
            <Badge>No account needed</Badge>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Everything is stored locally and works without a connection.
            {import.meta.env.DEV ? (
              <>
                {' '}
                To turn on sync, set{' '}
                <code className="rounded bg-surface px-1 py-0.5 text-[11px]">VITE_SUPABASE_URL</code>{' '}
                and{' '}
                <code className="rounded bg-surface px-1 py-0.5 text-[11px]">VITE_SUPABASE_ANON_KEY</code>{' '}
                when building, then follow <span className="text-ink">BUILD.md</span>.
              </>
            ) : (
              ' There is no account to create in this build.'
            )}
          </p>
        </div>
      </Section>
    );
  }

  return (
    <Section
      icon={signedIn ? <ShieldCheck size={17} /> : <Cloud size={17} />}
      title="Account & sync"
      description="Keep your phone and computer in step. Everything still works offline."
      action={
        <Badge tone={syncStatus === 'error' ? 'red' : signedIn ? 'green' : 'neutral'}>
          {syncStatus === 'error' ? 'Error' : signedIn ? 'Synced' : 'Local'}
        </Badge>
      }
    >
      <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                'h-2.5 w-2.5 shrink-0 rounded-full',
                syncStatus === 'error'
                  ? 'bg-red-500'
                  : syncStatus === 'syncing'
                    ? 'animate-pulse bg-amber-400'
                    : signedIn
                      ? 'bg-emerald-500'
                      : 'bg-muted/40',
              )}
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-ink">
                {statusText(syncStatus, syncEmail)}
              </div>
              <div className="mt-0.5 text-[11px] text-muted">
                {lastSyncedAt
                  ? `Last synced ${formatDistanceToNow(new Date(lastSyncedAt), { addSuffix: true })}`
                  : signedIn
                    ? 'Waiting for the first sync'
                    : 'Sign in to copy your shifts to another device'}
              </div>
            </div>
          </div>
          {signedIn ? (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                className="h-9 px-3 py-0 text-xs"
                disabled={busy || syncStatus === 'syncing'}
                onClick={() => void run(() => syncNow(), 'Sync complete.')}
              >
                <RefreshCw size={13} className={cn(syncStatus === 'syncing' && 'animate-spin')} />
                Sync now
              </Button>
              <Button
                variant="ghost"
                className="h-9 px-2.5 py-0 text-xs"
                disabled={busy}
                onClick={() => void run(() => signOut(), 'Signed out. Data stays on this device.')}
              >
                <LogOut size={13} /> Sign out
              </Button>
            </div>
          ) : null}
        </div>

        {localError ? (
          <p className="mt-3 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs leading-relaxed text-red-400">
            {localError}
          </p>
        ) : null}
      </div>

      {!signedIn ? (
        <div className="mt-4 space-y-4">
          <Button
            variant="secondary"
            className="h-11 w-full bg-white text-[#1f1f1f] hover:bg-white/90 dark:bg-white dark:text-[#1f1f1f]"
            disabled={busy}
            onClick={() => void onGoogle()}
          >
            <GoogleMark />
            Continue with Google
          </Button>

          <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.14em] text-muted">
            <span className="h-px flex-1 bg-line" />
            or use email
            <span className="h-px flex-1 bg-line" />
          </div>

          {showEmail ? (
            <form onSubmit={onEmail} className="space-y-3">
              <Field label="Email">
                <input
                  className="input"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </Field>
              <Field
                label="Password"
                hint={mode === 'signup' ? 'At least 6 characters.' : undefined}
              >
                <input
                  className="input"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                />
              </Field>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  className="text-xs font-medium text-accent"
                  onClick={() => {
                    setMode((current) => (current === 'signin' ? 'signup' : 'signin'));
                    setLocalError('');
                  }}
                >
                  {mode === 'signin' ? 'Create an account' : 'I already have an account'}
                </button>
                <Button variant="primary" type="submit" disabled={busy} className="h-10 px-4 py-0 text-xs">
                  {busy ? 'Working…' : mode === 'signin' ? 'Sign in' : 'Create account'}
                </Button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowEmail(true)}
              className="w-full rounded-xl border border-line px-3 py-2.5 text-xs font-medium text-muted transition hover:border-accent/40 hover:text-accent"
            >
              Use email instead
            </button>
          )}

          <p className="text-[10px] leading-relaxed text-muted">
            Sign-in is handled by your sync provider. Your shift data stays on this device
            until you sign in, and sync keeps working offline.
          </p>
        </div>
      ) : null}
    </Section>
  );
}
