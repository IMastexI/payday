import { useEffect, useMemo } from 'react';
import { formatDuration, formatMoney } from './core';
import { buildOverview, buildPayData } from './lib/calc';
import { formatShortDate } from './lib/format';
import {
  initBackButton,
  initNativeShell,
  syncNativeReminders,
  updateHomeWidget,
} from './lib/native';
import { runBackHandler } from './lib/backstack';
import { reminderContext } from './lib/reminders';
import { requestPersistentStorage } from './lib/storage';
import { useToday } from './lib/useToday';
import { useWebReminders } from './lib/useWebReminders';
import { startSync } from './sync/engine';
import { useAppStore } from './store/useAppStore';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { CalendarPage } from './pages/CalendarPage';
import { ShiftsPage } from './pages/ShiftsPage';
import { PayPage } from './pages/PayPage';
import { SavingsPage } from './pages/SavingsPage';
import { JobsPage } from './pages/JobsPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  const hydrated = useAppStore((state) => state.hydrated);
  const seeded = useAppStore((state) => state.seeded);
  const seed = useAppStore((state) => state.seed);
  const page = useAppStore((state) => state.page);
  const setPage = useAppStore((state) => state.setPage);
  const openEditor = useAppStore((state) => state.openShiftEditor);
  const theme = useAppStore((state) => state.settings.theme);
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const payments = useAppStore((state) => state.payments);
  const settings = useAppStore((state) => state.settings);

  const today = useToday();
  const payData = useMemo(
    () => buildPayData(jobs, shifts, holidays, settings.timeZone),
    [jobs, shifts, holidays, settings.timeZone],
  );
  const overview = useMemo(
    () =>
      buildOverview(
        jobs.filter((job) => !job.archived),
        payData,
        payments,
        today,
        settings,
        settings.earningsGoal.amount,
        settings.earningsGoal.enabled,
      ),
    [jobs, payData, payments, today, settings],
  );

  const notificationContext = useMemo(
    () =>
      reminderContext({
        today,
        nextPayday: overview.nextPayday?.period.payday ?? null,
        nextPaydayDays: overview.nextPayday?.daysUntil ?? null,
        earned: overview.currentEarned,
        currency: overview.jobs[0]?.job.currency ?? settings.currency,
        locale: settings.locale,
        period: overview.nextPayday?.period ?? overview.jobs[0]?.current.period ?? null,
      }),
    [today, overview, settings.currency, settings.locale],
  );

  useWebReminders(settings, notificationContext);

  useEffect(() => {
    void initNativeShell(theme);
  }, [theme]);

  useEffect(() => {
    let remove: (() => void) | undefined;
    let cancelled = false;
    void initBackButton(() => {
      if (runBackHandler()) return true;
      const store = useAppStore.getState();
      if (store.editor.open) {
        store.closeShiftEditor();
        return true;
      }
      if (store.page !== 'dashboard') {
        store.setPage('dashboard');
        return true;
      }
      return false;
    }).then((cleanup) => {
      if (cancelled) cleanup();
      else remove = cleanup;
    });
    return () => {
      cancelled = true;
      remove?.();
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    startSync();
    void requestPersistentStorage();
  }, [hydrated]);

  // Safety net: if IndexedDB is unavailable the store never reports hydration,
  // which would leave the app on the loading bar for ever.
  useEffect(() => {
    if (hydrated) return;
    const timer = window.setTimeout(() => {
      if (!useAppStore.getState().hydrated) useAppStore.getState().setHydrated(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const period = overview.jobs[0]?.current.period;
    void updateHomeWidget({
      periodLabel: period
        ? `${formatShortDate(period.start)} – ${formatShortDate(period.end)}`
        : 'This period',
      amount: formatMoney(overview.currentEarned, settings.currency),
      hours: formatDuration(overview.currentHours),
      nextPayday: overview.nextPayday
        ? formatShortDate(overview.nextPayday.period.payday)
        : 'No payday yet',
      progress: Math.round(overview.goal.percent),
      goalEnabled: settings.earningsGoal.enabled,
    });
    void syncNativeReminders(settings, notificationContext);
  }, [hydrated, overview, settings, notificationContext]);

  useEffect(() => {
    if (hydrated && !seeded) seed();
  }, [hydrated, seeded, seed]);

  useEffect(() => {
    const desktop = window.paydayDesktop;
    if (!desktop) return;
    return desktop.onMenuAction((action) => {
      if (action === 'new-shift') openEditor();
      if (action === 'open-settings') setPage('settings');
    });
  }, [openEditor, setPage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (useAppStore.getState().editor.open) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key.toLowerCase() === 'n') {
        event.preventDefault();
        openEditor();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openEditor]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b0c10' : '#f7f8fb');
  }, [theme]);

  if (!hydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas">
        <span className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-2">
          <span className="block h-full w-1/2 animate-pulse rounded-full bg-accent" />
        </span>
      </div>
    );
  }

  return (
    <Layout>
      {page === 'dashboard' ? <DashboardPage /> : null}
      {page === 'calendar' ? <CalendarPage /> : null}
      {page === 'shifts' ? <ShiftsPage /> : null}
      {page === 'pay' ? <PayPage /> : null}
      {page === 'savings' ? <SavingsPage /> : null}
      {page === 'jobs' ? <JobsPage /> : null}
      {page === 'settings' ? <SettingsPage /> : null}
    </Layout>
  );
}
