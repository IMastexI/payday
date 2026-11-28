import { useEffect } from 'react';
import type { Settings } from '../core';
import { isNativeApp } from './native';
import { notificationPermission, showWebNotification } from './notifications';
import {
  markReminderSeen,
  planReminders,
  reminderAlreadySeen,
  type ReminderContext,
} from './reminders';
import { useAppStore } from '../store/useAppStore';

const MAX_DELAY = 7 * 24 * 60 * 60 * 1000;

/**
 * Web/Electron reminder runner. Android uses native local notifications
 * instead, so this deliberately does nothing there to avoid duplicates.
 */
export function useWebReminders(settings: Settings, context: ReminderContext): void {
  useEffect(() => {
    if (typeof window === 'undefined' || isNativeApp()) return;
    const now = new Date();
    const timers: number[] = [];
    const plan = planReminders(now, settings.notifications, context, { shiftDays: 7 });

    for (const reminder of plan) {
      const delay = reminder.at.getTime() - now.getTime();
      if (delay <= 0 || delay > MAX_DELAY) continue;
      const timer = window.setTimeout(() => {
        if (reminderAlreadySeen(reminder.key)) return;
        markReminderSeen(reminder.key);
        if (notificationPermission() === 'granted') {
          showWebNotification(reminder.title, reminder.body);
        } else {
          useAppStore.getState().pushToast({
            message: `${reminder.title} — ${reminder.body}`,
          });
        }
      }, delay);
      timers.push(timer);
    }

    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [settings, context]);
}
