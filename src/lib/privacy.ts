/**
 * Privacy copy and links. A publisher should set VITE_PRIVACY_URL to the
 * public web page that hosts PRIVACY.md, and VITE_PRIVACY_CONTACT to a
 * monitored support address, before shipping to Google Play.
 */

export const PRIVACY_URL = (import.meta.env.VITE_PRIVACY_URL ?? '').trim();
export const PRIVACY_CONTACT = (import.meta.env.VITE_PRIVACY_CONTACT ?? '').trim();
export const PRIVACY_UPDATED = '28 November 2026';
export const APP_VERSION = '1.1.0';

export interface PolicySection {
  title: string;
  body: string;
}

export const PRIVACY_SECTIONS: PolicySection[] = [
  {
    title: 'What stays on this device',
    body: 'Jobs, shifts, breaks, notes, templates, holidays, recorded pay, savings pots, earnings goals and settings are saved in this app’s private storage. They are not uploaded anywhere unless you choose to sign in and sync.',
  },
  {
    title: 'What syncs if you sign in',
    body: 'If you create an account, the same shift data plus your email address is stored with the sync provider so your phone and computer can stay in step. Records carry timestamps so the newest edit wins.',
  },
  {
    title: 'Signing in with Google',
    body: 'Google shares your name, email address and profile picture with the sign-in service. The app only receives your email address and a stable account ID. No Google data is used for advertising.',
  },
  {
    title: 'What is never collected',
    body: 'No advertising SDKs, no third-party analytics, no location tracking, no contacts, no camera or microphone access. The app does not sell or share personal data.',
  },
  {
    title: 'Retention and deletion',
    body: 'Local data stays until you delete it in the app or uninstall. Synced data stays until you delete your account. Settings → Privacy & data can erase everything on this device, or permanently delete your account and all synced records.',
  },
  {
    title: 'Your choices',
    body: 'You can use every feature without an account. You can export a CSV or a full JSON backup at any time, and you can revoke access from your Google account page.',
  },
  {
    title: 'Children',
    body: 'The app is intended for people old enough to work in their country and is not directed at children under 13.',
  },
  {
    title: 'Changes',
    body: 'If this notice changes, the updated date above changes with it. Material changes are highlighted in the app after an update.',
  },
];

export function privacyContactLine(): string {
  return PRIVACY_CONTACT
    ? `Questions or deletion requests: ${PRIVACY_CONTACT}`
    : 'Questions or deletion requests: use the support email listed on the store page.';
}
