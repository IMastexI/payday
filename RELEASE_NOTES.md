# Payday v1.0.0

The first stable release: log shifts, see what you should be paid, and put some
of it aside — all offline, with no account required.

## New in v1

### Savings pots
- Create a pot with a target, colour and optional target date.
- Add or take out money against an auditable ledger; balances are always derived
  from entries, so they cannot drift.
- Set a per-payday contribution and see how many paydays remain and the estimated
  finish date.
- A savings-rate slider suggests how much of each pay packet could go aside.
- Dashboard summary card and a dedicated Savings tab.

### Customisable reminders
- Edit the title and body for shift nudges and payday countdowns.
- Multiple "days before payday" offsets (on the day, 1 day, 3 days, 1 week, plus
  custom values).
- Choose separate reminder times for shifts and payday.
- Placeholders: `{when}`, `{days}`, `{payday}`, `{date}`, `{earned}`, `{period}`.
- Live preview and "send test notification".
- Android schedules a rolling 14-day window as inexact local notifications (no
  exact-alarm permission).

### Platform and reliability
- Data survives Windows uninstall; the app requests persistent browser storage.
- Five-item mobile navigation with Settings in the top bar.
- Accessible toasts (live region, full-size dismiss/undo targets).
- Android splash screen wired with icon and post-splash theme.
- Removed dead Android 15 edge-to-edge calls.
- Fixed reminder scheduling failures being silently swallowed.
- Savings pots sync and back up like every other record (backup schema stays
  backward compatible).

## Install

- **Windows:** `Payday-Setup-1.0.0.exe` (installer) or
  `Payday-Portable-1.0.0.exe`. Unsigned, so SmartScreen may warn.
- **Android:** `Payday-Android-1.0.0.apk` (sideload). Play bundle:
  `Payday-Android-1.0.0.aab`. Android 7.0+.

Data is local-only unless you provide Supabase credentials. Export a JSON backup
from Settings before uninstalling.

## Verification

- 86 unit tests pass (`npm test`).
- TypeScript project check and production build pass.
- Puppeteer smoke run covers onboarding, shift logging, calendar, shifts, pay,
  savings pot creation/funding, settings, privacy notice, responsive overflow at
  320–768 px, and local data wipe.
- Packaged Windows build launches.

## Known limitations

- Windows build is unsigned (SmartScreen warning) and has no auto-update yet.
- Reminders on the web only fire while the app is open or minimised; Android uses
  native local notifications.
- Supabase sync and Google sign-in require your own project credentials.
