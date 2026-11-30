# Google Play checklist

Everything that needs a decision or a hosted page is listed here. The app
itself is ready: target SDK 36, signed release builds, no ads, no analytics,
in-app account deletion and an in-app privacy notice.

## Build

```bash
npm run android:bundle   # release\Payday-Android-1.1.0.aab  (upload this)
npm run android:apk      # release\Payday-Android-1.1.0.apk  (sideload/testing)
```

The bundle is signed with `android/payday-release.keystore`. Keep that file and
`android/keystore.properties` safe; Play only accepts updates signed with the
same key (or with Play App Signing configured).

## Hosted pages you must provide

Google Play requires URLs, not in-app text:

1. **Privacy policy URL** — host `PRIVACY.md` (GitHub Pages, Notion, your site)
   and put the link in `VITE_PRIVACY_URL` before building. The same text is
   available offline in Settings → Privacy & data.
2. **Account deletion URL** — a public page that explains how to delete an
   account. Host a short page that says: "Open the app → Settings → Privacy &
   data → Delete account", plus the support email for people who no longer have
   the app. Use that URL in the Play Console "Data deletion" section.
3. **Support email** — set `VITE_PRIVACY_CONTACT` so the in-app notice shows it.

## Play Console answers

**App access**
: All functionality is available without signing in. No test credentials are
  needed. (Sign-in is optional sync.)

**Ads**
: No ads.

**Content rating**
: Utility/productivity. No user-generated public content, no social features,
  no violence, no gambling. Suitable for everyone; target audience 13+.

**Data safety**
: - Does the app collect or share data? **Yes, collect only when the user
    signs in** (optional account).
  - Data types: *Email address* (account management) and *App activity →
    Other user-generated content* (shift and pay records).
  - Collected data is **encrypted in transit**.
  - Users can **request deletion** (in-app and via the deletion URL).
  - Data is **not shared with third parties**, not used for advertising, and
    there is no optional analytics.
  - Everything else (jobs, shifts, notes) can be used entirely on-device
    without an account.

**Permissions**
: `POST_NOTIFICATIONS` (optional reminders), `RECEIVE_BOOT_COMPLETED` (restore
  reminders after a reboot), `INTERNET` (optional sync only). Reminders use
  inexact alarms, so the app does **not** request `SCHEDULE_EXACT_ALARM`. No
  location, camera, contacts, storage or phone permissions.

**Account deletion**
: In-app: Settings → Privacy & data → Delete account. Deletes the auth user and
  all synced rows via the `delete_my_account` SQL function, then optionally
  wipes the device. The hosted deletion URL covers people who uninstalled.

## Store listing assets

- App name: Payday (or your own name; the in-app UI has no branding)
- Short description (80 chars): "Log shifts, track hours and see exactly what
  you'll be paid — offline first."
- Full description: mention multiple jobs, penalty rates, overnight and DST,
  UK PAYE/NI estimates, savings pots with payday projections, customisable
  reminders, calendar, CSV/JSON export, optional sync.
- Screenshots: phone 1080×1920 minimum, 2–8 images. Use the flows in
  `screenshots/` as a starting point but capture fresh ones from a release
  build.
- Feature graphic: 1024×500 PNG.
- App icon: 512×512 PNG (already in `public/icon-512.png`).

## Versioning

Bump `versionCode` and `versionName` in `android/app/build.gradle` for every
upload. Bump `name`/`version` in `package.json` for desktop builds.
