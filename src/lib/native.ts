import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Settings } from '../core';
import { ensureNotificationPermission, showWebNotification } from './notifications';
import { planReminders, type ReminderContext } from './reminders';

interface PaydayWidgetPlugin {
  update(options: {
    data: {
      periodLabel: string;
      amount: string;
      hours: string;
      nextPayday: string;
      progress: number;
      goalEnabled: boolean;
    };
  }): Promise<void>;
  clear(): Promise<void>;
}

const PaydayWidget = registerPlugin<PaydayWidgetPlugin>('PaydayWidget');

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function isAndroid(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export async function initNativeShell(theme: 'dark' | 'light' = 'dark'): Promise<void> {
  if (!isNativeApp()) return;
  const dark = theme === 'dark';
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    // Android 15+ enforces edge-to-edge and ignores background/overlay calls.
    // Only the icon style is still controllable.
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
  } catch {
    /* Status bar control is cosmetic; never block startup. */
  }
}

/**
 * Wires the Android hardware/gesture back button. The callback returns true
 * when the app handled the press; otherwise Capacitor exits the app.
 */
export async function initBackButton(handle: () => boolean): Promise<() => void> {
  if (!isNativeApp()) return () => {};
  try {
    const { App } = await import('@capacitor/app');
    const listener = await App.addListener('backButton', () => {
      if (!handle()) void App.exitApp();
    });
    return () => {
      void listener.remove();
    };
  } catch {
    return () => {};
  }
}

export async function updateHomeWidget(data: {
  periodLabel: string;
  amount: string;
  hours: string;
  nextPayday: string;
  progress: number;
  goalEnabled: boolean;
}): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await PaydayWidget.update({ data });
  } catch {
    /* The widget plugin only exists in the Android build. */
  }
}

const CHANNEL_ID = 'payday-reminders';
const TEST_NOTIFICATION_ID = 4999;
const OWNED_ID_MIN = 5000;
const OWNED_ID_MAX = 905_000;

async function ensureChannel() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Payday reminders',
      description: 'Shift logging nudges and payday heads-ups.',
      importance: 3,
      visibility: 1,
      vibration: true,
    });
  } catch {
    /* Channels are Android-only. */
  }
  return LocalNotifications;
}

export async function requestNativeNotificationPermission(): Promise<string> {
  if (!isNativeApp()) return 'unsupported';
  const LocalNotifications = await ensureChannel();
  const result = await LocalNotifications.requestPermissions();
  return result.display;
}

export async function nativeNotificationStatus(): Promise<string> {
  if (!isNativeApp()) return 'unsupported';
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const result = await LocalNotifications.checkPermissions();
    return result.display;
  } catch {
    return 'unsupported';
  }
}

export async function syncNativeReminders(
  settings: Settings,
  context: ReminderContext,
): Promise<void> {
  if (!isNativeApp()) return;
  const notifications = settings.notifications;
  if (!notifications.shiftReminderEnabled && !notifications.paydayReminderEnabled) {
    await cancelNativeReminders();
    return;
  }

  const LocalNotifications = await ensureChannel();
  const permission = await LocalNotifications.checkPermissions();
  if (permission.display !== 'granted') return;

  await cancelOwnedNotifications(LocalNotifications);

  const plan = planReminders(new Date(), notifications, context, { shiftDays: 14 });
  if (plan.length === 0) return;

  const pending = plan.map((reminder) => ({
    id: reminder.id,
    title: reminder.title,
    body: reminder.body,
    channelId: CHANNEL_ID,
    smallIcon: 'ic_stat_payday',
    iconColor: '#8b7cf6',
    schedule: { at: reminder.at, allowWhileIdle: true },
    // Reminders do not need split-second accuracy. Inexact alarms avoid the
    // Play-sensitive "Alarms & reminders" permission entirely.
    isExactNotification: false,
  }));

  await LocalNotifications.schedule({ notifications: pending }).catch((error) => {
    console.warn('Could not schedule reminders', error);
  });
}

type LocalNotificationsPlugin = Awaited<ReturnType<typeof ensureChannel>>;

async function cancelOwnedNotifications(LocalNotifications: LocalNotificationsPlugin): Promise<void> {
  try {
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications
      .filter(
        (notification) =>
          notification.id >= OWNED_ID_MIN && notification.id <= OWNED_ID_MAX,
      )
      .map((notification) => ({ id: notification.id }));
    if (ours.length > 0) {
      await LocalNotifications.cancel({ notifications: ours });
    }
  } catch {
    /* getPending is unavailable on some older Android WebViews. */
  }
}

export async function cancelNativeReminders(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await cancelOwnedNotifications(LocalNotifications);
  } catch {
    /* Nothing scheduled. */
  }
}

/** Shows a reminder straight away so people can preview their copy. */
export async function sendTestNotification(title: string, body: string): Promise<boolean> {
  if (isNativeApp()) {
    const status = await requestNativeNotificationPermission();
    if (status !== 'granted') return false;
    const LocalNotifications = await ensureChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title,
          body,
          channelId: CHANNEL_ID,
          smallIcon: 'ic_stat_payday',
          iconColor: '#8b7cf6',
          schedule: { at: new Date(Date.now() + 1500) },
          isExactNotification: false,
        },
      ],
    }).catch((error) => {
      console.warn('Could not send test notification', error);
    });
    return true;
  }
  const permission = await ensureNotificationPermission();
  if (permission !== 'granted') return false;
  showWebNotification(title, body);
  return true;
}

export function notificationPermissionLabel(value: string): string {
  if (value === 'granted') return 'Notification permission granted.';
  if (value === 'denied') return 'Notifications are blocked in system settings.';
  if (value === 'prompt' || value === 'prompt-with-rationale' || value === 'default') {
    return 'Allow notifications to receive reminders.';
  }
  return 'Notifications are not available on this device.';
}

