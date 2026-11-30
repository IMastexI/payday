# Payday

An offline-first shift and pay tracker for hourly, shift-based and variable-income
workers. Log a shift once and Payday works out paid hours, penalties, overtime,
UK PAYE/NI and what you have earned so far — then helps you put some of it aside.

Built with React, TypeScript, Tailwind and Vite. Ships as a Windows desktop app
(Electron) and an Android app (Capacitor).

![Dashboard](screenshots/dashboard-shift.png)

## What it does

- **Shift logging** — overnight shifts, DST-safe periods, unpaid breaks and
  per-job penalty rules (weekend, night, public holiday).
- **Pay estimates** — UK PAYE + NI (including Scottish bands), or a flat rate,
  with optional overtime at daily or weekly thresholds.
- **Multiple jobs** — each with its own rate, rules and pay cycle. One dashboard
  shows the next payday and the current period.
- **Calendar and shift list** — month/week views, per-day totals, templates for
  repeat shifts.
- **Payslip check** — record take-home pay plus optional gross, PAYE and NI.
  Payday compares the payslip line by line, ranks the shifts that best explain any
  gap, shows the assumptions behind the estimate and lets you save or copy the
  summary as evidence. It never claims underpayment on its own.
- **Savings pots** — create a goal with a target, add or take out money against an
  auditable ledger, set a per-payday contribution and see how many paydays it will
  take. A savings-rate slider suggests what each pay packet could put away.
- **Customisable reminders** — edit the title and body for shift nudges and payday
  countdowns, choose multiple "days before" offsets and pick a reminder time.
  Templates support `{when}`, `{days}`, `{payday}`, `{date}`, `{earned}` and
  `{period}`.
- **Local-first data** — everything is stored on the device in IndexedDB. JSON
  backup and restore included. Optional Supabase sync if you supply credentials.
- **No ads, no analytics, no account required.**

## Install

### Windows

Download `Payday-Setup-1.1.0.exe` (installer) or `Payday-Portable-1.1.0.exe`
(no install) from the GitHub release. The build is unsigned, so SmartScreen may
show a warning.

Uninstalling does **not** delete your data. Export a backup from
Settings → Data first if you want a portable copy.

### Android

Download `Payday-Android-1.1.0.apk` and sideload it. The Play-ready bundle is
`Payday-Android-1.1.0.aab`. Minimum Android 7.0 (API 24), target API 36.

## Development

```bash
npm install
npm run dev          # web dev server
npm test             # unit tests (Vitest)
npm run typecheck    # TypeScript project check
npm run build        # production web build
npm run smoke        # Puppeteer smoke test (needs a preview server)
```

Preview server for the smoke test:

```bash
npx vite preview --port 4173 --strictPort
```

### Desktop

```bash
npm run electron:dev     # Vite + Electron with hot reload
npm run electron:build   # NSIS installer + portable exe in release/
```

### Android

```bash
npm run android:apk      # debug-signed release APK
npm run android:bundle   # Play-ready .aab
```

The Android build expects a JDK 21 and an Android SDK. See `BUILD.md` for the
toolchain paths used on this machine and the mirror-init workaround.

Release signing reads `android/keystore.properties` and
`android/payday-release.keystore`; both are gitignored and must be supplied
separately.

## Optional sync

Copy `.env.example` to `.env.local` and add your Supabase URL and anon key, then
apply `supabase/schema.sql`. Without keys the app stays local-only and the sync UI
explains how to enable it.

## Privacy

Read `PRIVACY.md`. Short version: data lives on your device, sync is optional,
and deleting the app removes local data — so backups are the safety net.

## Project layout

```
src/core/        pure domain logic: dates, shifts, pay, tax, savings
src/store/       Zustand store, persistence and migrations
src/sync/        Supabase client, merge and sync engine
src/lib/         notifications, backup, CSV, formatting, native bridges
src/pages/       Dashboard, Calendar, Shifts, Pay, Savings, Jobs, Settings
src/components/  UI primitives and shared sections
electron/        desktop shell
android/         Capacitor Android project (keystore excluded)
research/        feature research and platform audit
```

## Licence

MIT.
