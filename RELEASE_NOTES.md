# Payday v1.1.0

The payslip check release. Payday already told you *that* your pay differed from
the estimate; v1.1 helps you see *why* — offline, with no account and no new
permissions.

## New: payslip explainer

- Record take-home pay as before, then optionally add the **gross, PAYE and NI**
  printed on the payslip.
- See a verdict, not a chart: paid vs expected, the net gap in pounds and as a
  percentage, and roughly how many paid hours that gap represents.
- Compare **line by line** — gross, PAYE, NI and net — with the difference for
  each line.
- Get a ranked list of **shifts and lines that could explain the gap**: a missing
  shift, a break treated differently, an unapplied weekend/night/holiday premium,
  a different PAYE or NI figure, or a gross mismatch.
- Reasons are shown as alternatives, never added together, and each one is worded
  as something to check. The screen states plainly that it is an estimate, not
  proof of underpayment.
- A net-pay arithmetic check warns when `gross − PAYE − NI` does not match the net
  entered.
- **Copy summary** or **save as evidence** as a plain-text file with the period,
  expected and actual lines, ranked reasons and assumptions.
- Older payment records and backups keep working; the new fields are optional.
- The payments CSV now includes actual gross, PAYE and NI columns.

## Also included

Everything from v1.0.0: savings pots with an auditable ledger and projections,
customisable shift/payday reminders with placeholders and test sends, multiple
jobs, calendar views, UK PAYE/NI or flat-rate estimates, JSON backup/restore, and
optional Supabase sync.

## Install

- **Windows:** `Payday-Setup-1.1.0.exe` (installer) or
  `Payday-Portable-1.1.0.exe`. Unsigned, so SmartScreen may warn.
- **Android:** `Payday-Android-1.1.0.apk` (sideload). Play bundle:
  `Payday-Android-1.1.0.aab`. Android 7.0+.

Data is local-only unless you provide Supabase credentials. Uninstalling the
Windows app keeps your data; export a JSON backup from Settings before wiping a
device.

## Verification

- 97 unit tests pass (`npm test`), including 11 new payslip-explainer cases for
  matching, net-only entry, line breakdowns, missing shifts, breaks, premiums,
  tax differences, overpayments and empty periods.
- TypeScript project check and production build pass.
- Puppeteer smoke run now records gross/PAYE/NI, asserts the below-estimate
  verdict and ranked PAYE reason, opens the full explanation, checks the
  assumptions and disclaimer, and still covers savings, settings, responsive
  overflow at 320–768 px and local data wipe.
- Windows and Android artifacts are rebuilt from the tagged source.

## Known limitations

- The explainer compares against Payday's estimate. It does not know your
  employer's tax code, pension, student loan plan, holiday pay or bonuses, so a
  gap can be legitimate. Always check the contract and payslip.
- Windows build is unsigned (SmartScreen warning) and has no auto-update.
- Web reminders only fire while the app is open or minimised; Android uses native
  local notifications.
- Supabase sync and Google sign-in require your own project credentials.
