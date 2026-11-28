import {
  Briefcase,
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  PiggyBank,
  Plus,
  Settings as SettingsIcon,
  Wallet,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useAppStore, type Page } from '../store/useAppStore';
import { cn } from '../lib/cn';
import { Button } from './ui';
import { ShiftEditor } from './ShiftEditor';
import { ToastHost } from './ToastHost';
import { Onboarding } from './Onboarding';
import { syncConfigured } from '../sync/supabase';

const navItems: { page: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { page: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { page: 'calendar', label: 'Calendar', icon: CalendarDays },
  { page: 'shifts', label: 'Shifts', icon: ListChecks },
  { page: 'pay', label: 'Pay', icon: Wallet },
  { page: 'savings', label: 'Savings', icon: PiggyBank },
  { page: 'jobs', label: 'Jobs', icon: Briefcase },
  { page: 'settings', label: 'Settings', icon: SettingsIcon },
];

const mobileNav: typeof navItems = [
  { page: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { page: 'calendar', label: 'Calendar', icon: CalendarDays },
  { page: 'shifts', label: 'Shifts', icon: ListChecks },
  { page: 'pay', label: 'Pay', icon: Wallet },
  { page: 'savings', label: 'Save', icon: PiggyBank },
];

const pageHint: Partial<Record<Page, string>> = {
  dashboard: 'This period at a glance',
  calendar: 'Plan and review days',
  shifts: 'Every shift you have logged',
  pay: 'Periods, payslips and history',
  savings: 'Pots, goals and payday plans',
  jobs: 'Rates, cycles and rules',
  settings: 'Preferences and data',
};

export function Layout({ children }: { children: ReactNode }) {
  const page = useAppStore((state) => state.page);
  const setPage = useAppStore((state) => state.setPage);
  const openEditor = useAppStore((state) => state.openShiftEditor);
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);

  return (
    <div className="min-h-dvh bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col border-r border-line bg-surface/60 px-4 py-5 backdrop-blur-xl md:flex lg:w-[252px] lg:px-5">
        <nav className="space-y-1" aria-label="Main">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => setPage(item.page)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  active
                    ? 'bg-accent/12 text-ink'
                    : 'text-muted hover:bg-surface-2 hover:text-ink',
                )}
              >
                <Icon
                  size={18}
                  className={cn(
                    'transition',
                    active ? 'text-accent' : 'text-muted group-hover:text-ink',
                  )}
                />
                <span className="flex-1 text-left">{item.label}</span>
                {active ? <span className="h-1.5 w-1.5 rounded-full bg-accent" /> : null}
              </button>
            );
          })}
        </nav>

        <div className="mt-5">
          <Button variant="primary" className="w-full" onClick={() => openEditor()}>
            <Plus size={16} /> Log shift
          </Button>
        </div>

        <div className="mt-auto space-y-3 pt-8">
          <div className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink">
                {jobs.filter((job) => !job.archived).length} active jobs
              </span>
              <span className="text-muted">{shifts.length} shifts</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Saved on this device first, so it works offline.
            </p>
          </div>
          <SyncRow />
        </div>
      </aside>

      <div className="md:pl-[236px] lg:pl-[252px]">
        <TopBar />
        <main className="page-enter mx-auto w-full max-w-[1360px] px-4 pb-32 pt-4 sm:px-6 md:pb-14 md:pt-7 lg:px-10">
          {children}
        </main>
      </div>

      <LogShiftFab />
      <BottomNav />
      <ShiftEditor />
      <ToastHost />
      <Onboarding />
    </div>
  );
}

function TopBar() {
  const page = useAppStore((state) => state.page);
  const setPage = useAppStore((state) => state.setPage);
  const current = navItems.find((item) => item.page === page);

  return (
    <header className="safe-top sticky top-0 z-20 border-b border-line/80 bg-canvas/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-10">
        <div className="flex min-w-0 items-baseline gap-3">
          <h1 className="truncate text-[17px] font-semibold tracking-tight text-ink md:text-lg">
            {current?.label ?? 'Dashboard'}
          </h1>
          <span className="hidden truncate text-xs text-muted lg:inline">
            {pageHint[page] ?? ''}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPage('settings')}
            aria-label="Settings"
            aria-current={page === 'settings' ? 'page' : undefined}
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-muted transition hover:text-ink md:hidden',
              page === 'settings' && 'text-ink',
            )}
          >
            <SettingsIcon size={16} />
          </button>
          <SyncBadge />
        </div>
      </div>
    </header>
  );
}

export function SyncBadge() {
  const setPage = useAppStore((state) => state.setPage);
  const status = useAppStore((state) => state.syncStatus);
  const email = useAppStore((state) => state.syncEmail);

  const label = !syncConfigured
    ? 'Saved locally'
    : status === 'syncing'
      ? 'Syncing'
      : status === 'error'
        ? 'Sync issue'
        : status === 'synced' && email
          ? 'Synced'
          : 'Saved locally';

  const tone = !syncConfigured
    ? 'bg-emerald-500'
    : status === 'error'
      ? 'bg-red-500'
      : status === 'syncing'
        ? 'bg-amber-400'
        : email
          ? 'bg-emerald-500'
          : 'bg-emerald-500';

  return (
    <button
      type="button"
      onClick={() => setPage('settings')}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-muted transition hover:text-ink"
      aria-label={`${label}. Open account settings`}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', tone, status === 'syncing' && 'animate-pulse')} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function SyncRow() {
  const setPage = useAppStore((state) => state.setPage);
  const status = useAppStore((state) => state.syncStatus);
  const email = useAppStore((state) => state.syncEmail);

  let text = 'Not signed in';
  if (!syncConfigured) text = 'Local-only mode';
  else if (status === 'error') text = 'Sync needs attention';
  else if (status === 'syncing') text = 'Syncing changes…';
  else if (email) text = email;

  return (
    <button
      type="button"
      onClick={() => setPage('settings')}
      className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[11px] text-muted transition hover:text-ink"
    >
      <span
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          status === 'error' ? 'bg-red-500' : email ? 'bg-emerald-500' : 'bg-muted/50',
        )}
      />
      <span className="truncate">{text}</span>
    </button>
  );
}

function LogShiftFab() {
  const openEditor = useAppStore((state) => state.openShiftEditor);
  return (
    <button
      type="button"
      onClick={() => openEditor()}
      aria-label="Log a shift"
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+84px)] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-white shadow-[0_16px_40px_-12px_rgb(var(--accent))] transition active:scale-95 md:hidden"
    >
      <Plus size={24} strokeWidth={2.4} />
    </button>
  );
}

function BottomNav() {
  const page = useAppStore((state) => state.page);
  const setPage = useAppStore((state) => state.setPage);
  return (
    <nav
      aria-label="Main"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-between gap-0.5 px-1 pb-1 pt-1">
        {mobileNav.map((item) => {
          const Icon = item.icon;
          const active = page === item.page;
          return (
            <button
              key={item.page}
              type="button"
              onClick={() => setPage(item.page)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 pb-1.5 pt-1 text-[9.5px] font-medium transition active:scale-[0.97] min-[360px]:text-[10px]',
                active ? 'text-ink' : 'text-muted',
              )}
            >
              <span
                className={cn(
                  'flex h-8 w-11 items-center justify-center rounded-full transition',
                  active ? 'bg-accent/15 text-accent' : 'text-muted',
                )}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
              </span>
              <span className="w-full truncate text-center leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
