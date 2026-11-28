# Payday v1 — research debrief and next-release plan

**Date:** 28 November 2026
**Inputs:** `research/feature-ideas.md` (shift-worker demand research) and
`research/platform-audit.md` (Android/Windows audit). Both contain the full
evidence notes and source links.

---

## 1. What v1 ships

| Area | Shipped |
|---|---|
| Shift maths | Overnight, DST-safe periods, breaks, weekend/night/public-holiday penalties, overtime thresholds |
| Pay | UK PAYE + NI (incl. Scottish bands), flat-rate mode, actual-vs-estimated payments |
| Jobs | Multiple jobs, per-job rates/rules/pay cycles, templates |
| Savings | Pots with targets, per-payday contribution, ledger of deposits/withdrawals, payday projections, target-date pacing, savings-rate suggestion |
| Reminders | Editable title/body, template placeholders, multiple day offsets, chosen times, test notification, rolling 14-day native schedule |
| Data | IndexedDB local-first, persistent-storage request, validated JSON backup/restore, CSV exports, optional Supabase sync |
| Platforms | Windows NSIS + portable, Android APK/AAB, target API 36 |

The v1 codebase deliberately stayed a **calculator and planner**, not a bank:
it never moves money, never holds a balance, and works with no account.

---

## 2. What the research says people want

Three findings dominate the evidence.

1. **They want to know if the payslip is wrong.** Hospitality workers describe
   pay rounded down by 30 minutes despite working late; ACAS unpaid-wage cases
   rose ~17% in 2024–25. Payday already shows *that* actual pay differs from the
   estimate; it does not explain *why*.
2. **Variable income needs a buffer, not a budget.** The repeated playbook is
   "budget on the lowest month, sweep the surplus into a buffer, split
   percentages into named buckets". The pots feature is the right foundation but
   has no buffer-health or payday-split view.
3. **Notification volume is the category's self-inflicted wound.** Deputy's
   third-largest complaint is repetitive pushes. Payday now has custom copy,
   multiple offsets and quiet times — the next step is explicit quiet hours, a
   two-a-day cap and a weekly digest.

Two supporting signals:

- **Calendar export (ICS) is the most damning missing feature** in the
  competitor set; Sling reviewers call its absence disqualifying.
- **No competitor shows holiday-pay accrual** (12.07% for irregular-hours
  workers), even though it is statutory and cheap to compute.

---

## 3. Gap analysis: current design vs demand

| Capability | Payday v1 | Demand | Verdict |
|---|---|---|---|
| Overnight/DST/penalty maths | Have | High | Moat — keep |
| UK PAYE + NI | Have | High | Moat — extend with pension/student loan |
| Multiple jobs, offline | Have | High | Moat — advertise it |
| Savings pots + projections | Have | High | Parity with neobanks, without a bank |
| Payslip comparison | Partial | High | **Extend**: line breakdown + reasons |
| Holiday pay accrual | Missing | Med–High | **Add** (12.07%, toggleable) |
| ICS calendar export | Missing | High | **Add** (offline-safe, no OAuth) |
| Quiet hours / digest | Partial | High | **Add** on top of current reminder settings |
| Pay forecast (low/base/high) | Missing | Med–High | Next after payslip check |
| Pension / student loan | Missing | Med | Needed for credible net pay |
| App lock / encrypted backup | Missing | Med | Privacy positioning |
| Tablet/desktop workspace | Partial | Med | Rail + two-pane pay page |

---

## 4. Prioritised roadmap

### v1.1 — trust and speed (small, high impact)

1. **Payslip gap explainer.** Keep the existing actual-pay entry; add gross, tax,
   NI and net fields. Show a verdict, not a chart:
   *"Paid £1,842.10. Expected £1,910.60. Gap £68.50 (3.6%) — about 5.5 hours at
   £12.40. These 2 shifts explain most of it."* Never claim underpayment; show
   assumptions (tax code, pension %, loan plan) above the number.
2. **Set-aside presets for pots.** One tap creates Tax (25% estimate), Holiday
   (12.07% accrual) and Buffer pots. Reuse the existing ledger and projection.
3. **Quiet hours + digest.** Quiet 22:00–07:00 by default, per-type switches, max
   two scheduled pushes a day, Sunday digest. Answers the top complaint.
4. **Holiday pay accrual.** Show accrued holiday pay in £ and hours on the pay
   page; mark as estimate.
5. **Backup nudge and "Take your data".** Prompt export after 30 days or N shifts,
   surface restore *before* disaster, and state plainly that uninstall removes
   local data.

### v1.2 — planning features (medium)

1. **Payday Split.** One bar across existing pots, % and £ handles, "apply to
   every payday", footer: "Payday doesn't move money. You do."
2. **Buffer Health.** Weeks of essentials covered, lowest recent month, "add 1%".
3. **Low/base/high forecast.** Three scenarios from recent shifts plus a
   lowest-month stress test.
4. **ICS export.** Per-job feed, read-only family link, no server.
5. **Pension + student loan** in the net-pay engine with dated thresholds.
6. **Accessibility pass.** 200% type, contrast theme, screen-reader money labels,
   chart "view as table".

### v2 / partnerships (large)

- Optional, isolated Open Banking ("did the money land?"), never in the core.
- Encrypted backup + biometric/per-job lock.
- Evidence Pack: dated dispute record with anomaly list and PDF/CSV.
- Google/Apple Wallet pass; lock-screen earnings.
- Sole-trader module (mileage, receipts, CIS) as a separate SKU.

### Explicit non-goals

Open Banking in the core, round-ups, RTI filing, receipt OCR, wearables/voice.
Each adds licensing, regulatory or maintenance cost that dilutes the offline,
no-account promise.

---

## 5. Integrations, ranked

1. **ICS calendar export** — highest demand, zero infrastructure.
2. **Android widget family** (2×2, 4×2, 4×4) with correct cross-midnight handling.
3. **Wallet pass** — next shift + period estimate, no permissions.
4. **Google Sheets append** (opt-in, one-way) on top of existing CSV.
5. **Open Banking** — isolated, optional, FCA-authorised partner.
6. **HMRC app deep links** — not APIs.
7. **Payroll/payslip verification partnership.**

---

## 6. Mock screen concepts

Wireframe-level specs; each maps to a roadmap item.

### 6.1 Payslip Gap
```
┌ Payslip · 14–20 Nov ─────────────────────┐
│ Expected net            £1,910.60        │
│ Paid net                £1,842.10        │
│ ┌──────────────────────────────────────┐ │
│ │ Gap  £68.50 (3.6%)  ≈ 5.5 h @ £12.40 │ │
│ └──────────────────────────────────────┘ │
│ Shifts that explain it                   │
│  Tue 18  logged 6h  · rostered 8h  −£24.80│
│  Fri 21  no penalty applied        −£31.20│
│ Assumptions: 1257L · pension 5% · Plan 2 │
│ [ Save as evidence ]      [ Edit payslip ]│
└──────────────────────────────────────────┘
```

### 6.2 Payday Split
```
┌ Split this payday · £1,842.10 ───────────┐
│ Bills      ████████████████░░░░  55% £1,013│
│ Buffer     ██████░░░░░░░░░░░░░░  15%  £276│
│ Tax        ████░░░░░░░░░░░░░░░░  10%  £184│
│ Holiday    ███░░░░░░░░░░░░░░░░░   8%  £147│
│ Spending   █████░░░░░░░░░░░░░░░  12%  £221│
│ [ Apply to every payday ]                 │
│ Payday doesn't move money. You do.        │
└──────────────────────────────────────────┘
```

### 6.3 Buffer Health
```
┌ Buffer ──────────────────────────────────┐
│  ██████████████░░░░  3.2 weeks covered   │
│  Lowest recent month: 1.1 weeks          │
│  ▁▂▃▅▆▇  last 6 months                   │
│  "At your lowest month this lasts 8 days"│
│  [ Add 1% to buffer ]                    │
└──────────────────────────────────────────┘
```

### 6.4 Notification Control
```
┌ Reminders ───────────────────────────────┐
│ Shift nudge        [ on ]  21:00         │
│ Payday countdown   [ on ]  09:00  1,0 d  │
│ Weekly digest      [ on ]  Sun 18:00     │
│ Quiet hours        [ on ]  22:00–07:00   │
│ Max 2 scheduled pushes per day           │
│ ┌ Preview ────────────────────────────┐  │
│ │ Payday tomorrow                     │  │
│ │ 10 Jan is nearly here. £420.50 so far│ │
│ └─────────────────────────────────────┘  │
│ [ Send test ]                            │
└──────────────────────────────────────────┘
```

### 6.5 Set-Aside Pot Detail
```
┌ Holiday fund ────────────────────────────┐
│ £420 of £900          47%  █████░░░░░    │
│ Rule: 12.07% of each payday ≈ £22.20     │
│ 9 paydays left · est. 27 Feb             │
│ Ledger                                   │
│  + £22.20  20 Nov  holiday accrual       │
│  + £50.00  14 Nov  payday sweep          │
│  − £18.00   2 Nov  train tickets         │
│ [ Add money ]            [ Take out ]    │
└──────────────────────────────────────────┘
```

### 6.6 Payday Morning
```
┌ Payday ──────────────────────────────────┐
│ £1,842.10 landed                          │
│ Expected £1,910.60 · −£68.50 [ Check why ]│
│ Suggested: Buffer £276 · Tax £184 · Fun £74│
│ Next payday 12 Dec · 14 days              │
│ Buffer +£276 this month                   │
└──────────────────────────────────────────┘
```

### 6.7 Evidence Pack
```
┌ Evidence pack · 1 Sep – 30 Nov ──────────┐
│ Café Mocha · 46 shifts · 318.5 h         │
│ Estimated £4,912.40 · recorded £4,780.10 │
│ Flags: 2 shifts with no matching payment  │
│        1 week below minimum-wage average  │
│ [ Export PDF ]  [ Export CSV ]           │
│ Nothing leaves your device unless you share│
└──────────────────────────────────────────┘
```

### 6.8 Tablet / desktop workspace
```
┌ rail ┬ Periods ────────┬ Detail ──────────────┐
│ Home │ 14–20 Nov  £612 │ Tue 18 · 09:00–17:00 │
│ Cal  │ 7–13 Nov   £498 │ 7h 30m · £99.20      │
│ Shifts│ 31–6 Nov  £530 │ Weekend 1.5× · PAYE  │
│ Pay  │ …               │ [ Edit ] [ Duplicate ]│
│ Save │                 │                      │
└──────┴─────────────────┴──────────────────────┘
```

---

## 7. Platform and release risks

Fixed in this release:

- Removed `SCHEDULE_EXACT_ALARM`; reminders schedule as **inexact** alarms and
  failures are logged instead of silently swallowed.
- Uninstall no longer deletes app data (`deleteAppDataOnUninstall: false`).
- `navigator.storage.persist()` requested at startup.
- Bottom nav reduced to five destinations; Settings moved to the top bar.
- Toast is a live region with full-size dismiss/undo targets.
- Splash screen wired with icon, background and post-splash theme.
- Dead Android 15 edge-to-edge calls removed.
- Placeholder contrast raised to full `--muted`.

Still open:

| Item | Owner action |
|---|---|
| Windows code signing | OV cert or Azure Artifact Signing; SmartScreen warns until reputation builds |
| Play data-safety form | Declare email + financial info if sync ships; strip sync for "collect nothing" |
| Public account-deletion URL | Required by Play; host a no-login page |
| Privacy policy URL | Host `PRIVACY.md`; set `VITE_PRIVACY_URL` |
| 12-tester / 14-day closed test | Calendar blocker for new personal Play accounts |
| Tablet rail / two-pane | Scheduled for v1.2 |
| Widget families | v1.2 |
| Auto-update | After signing |

---

## 8. Recommended next action

Ship **v1.1 = Payslip Gap + Set-aside presets + Quiet hours**. All three reuse
data and UI that already exist, need no new permissions or servers, and together
close the loop the research identifies: *what I worked → what I should be paid →
what I keep*.
