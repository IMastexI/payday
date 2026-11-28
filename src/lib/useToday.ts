import { useEffect, useState } from 'react';
import { todayISO } from '../core';
import type { ISODate } from '../core';

/**
 * Keeps "today" fresh across midnight, app focus and returning from the
 * background. Without this, widgets and reminders can use yesterday's date.
 */
export function useToday(): ISODate {
  const [today, setToday] = useState<ISODate>(() => todayISO());

  useEffect(() => {
    const refresh = () => setToday(todayISO());
    const scheduleMidnight = () => {
      const now = new Date();
      const next = new Date(now);
      next.setHours(24, 0, 2, 0);
      return window.setTimeout(() => {
        refresh();
        timer = scheduleMidnight();
      }, Math.max(1000, next.getTime() - now.getTime()));
    };
    let timer = scheduleMidnight();

    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return today;
}
