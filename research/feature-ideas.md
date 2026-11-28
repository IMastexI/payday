# Payday — Feature Research: What Hourly & Shift Workers Want

**Prepared:** 28 November 2026 · **Scope:** UK hourly-paid, shift-based and variable-income workers · **Purpose:** prioritise Payday's next three releases

**[Evidence]** = backed by a linked source. **[Opinion]** = researcher judgement to test, not ship on faith. Payday's feature set comes from `src/core/*`, `src/pages/SavingsPage.tsx`, `src/lib/notifications.ts`, `src/pages/SettingsPage.tsx` and `STORE.md`.

---

## Executive summary

Payday already does what competitors do badly: correct shift maths (overnight, DST, penalties, overtime), UK PAYE/NI estimates, offline-first storage, and pots with targets, contributions and projections. The gap is **closing the loop between "what I worked" and "what I should be paid"**, and turning pots into a plan that survives a bad month.

Three themes recur:

1. **Trust in the number.** Workers want to know the payslip is wrong, and by how much. **[Evidence]**
2. **Variable income needs a buffer, not a budget.** Budget on the lowest month, sweep surplus into a buffer — no shift tracker models this. **[Evidence]**
3. **Notification volume is the category's self-inflicted wound.** Deputy's top complaints after freezes (13%) and login failures (9%) are repetitive pushes (7%). **[Evidence]**

### Top 10 opportunities, ranked by impact ÷ effort

Ranking is **[Opinion]**; demand signals are **[Evidence]**.

| # | Opportunity | Impact | Effort | Why |
|---|---|---|---|---|
| 1 | **Payslip gap explainer** — turn the existing actual-vs-estimate difference into reasons | High | S | The difference is shown; the reasons are the missing half. |
| 2 | **Set-aside presets** — tax, holiday and buffer templates for pots | High | S–M | Pots exist; guidance is the gap. |
| 3 | **Quiet hours, per-type toggles, digest** | High | S | Answers the top scheduling complaint. |
| 4 | **ICS calendar export** | High | S–M | Sling's most damning review is its absence. |
| 5 | **Holiday pay accrual (12.07%)** | Med–High | S | Statutory; almost nobody shows it. |
| 6 | **Low/base/high pay forecast** | Med–High | M | Matches how variable earners plan. |
| 7 | **Payday split across pots** | Med–High | M | Salary Sorter, without a bank. |
| 8 | **Lock-screen live earnings** | Med | M | Repeated request; extends the widget. |
| 9 | **Pension + student loan lines** | Med | M | Completes the payslip picture. |
| 10 | **App lock + encrypted backup** | Med | M | Privacy is the positioning. |

**Non-goals:** Open Banking, round-ups, RTI, receipt OCR — each adds licensing cost that dilutes the offline promise.

---

## 1. Shift logging

**Requests [Evidence].** Hours Tracker reviews repeat small asks: duplicate a previous day, edit a job's tax rate, password-protect a job, get a daily clock-in email, finish an entry faster. They also note a redesign that removed the time dial and worsened large-font use — "modernising" input can be a regression for someone logging a shift one-handed.

**Failures elsewhere [Evidence].** Deputy users report freezes, login failures and notification spam; one wrote they *"haven't been able to view my timesheet in MONTHS"*. Shiftbase mobile can't edit shifts or copy availability; Time Clock Wizard has no offline mode; Sling's widget and Android notifications fail.

**Implication [Opinion].** Offline is an advantage to advertise, not just implement. v1.1 is about **speed and repair**:

- Repeat a whole week's pattern in one action (single-shift duplicate already ships).
- Inline override of computed fields with a visible flag, so overrides never silently rot.
- A **"3 shifts unconfirmed"** dashboard state — the counterweight to automation, given how unreliable competitors' geofenced detection proved.

---

## 2. Pay accuracy

Payday's strongest moat and its least exploited one.

**The pain is specific [Evidence].** Hospitality workers describe pay rounded down 30 minutes despite working late — *"lose multiple hours of pay"*. A Wagestream user reports wrong shift hours. ACAS early conciliation cases for unpaid wages rose roughly 17% in 2024–25, with ~49% of hospitality workers reporting work problems.

**Payslip gap explainer [Opinion].** Payday already compares an entered actual payment against its net estimate. Extend that to gross, tax, NI and net (optionally pension and student loan), and explain the gap. Output is a verdict, not a chart:

> "Paid £1,842.10. Expected £1,910.60. Gap: **£68.50 (3.6%)** — about 5.5 hours at £12.40. Likely cause: 2 shifts logged 6h but rostered 8h."

**Rules:** say "these shifts explain most of it", never "you were underpaid"; show assumptions (tax code, pension %, loan plan) above the number; make confirmed payslips immutable, with edits creating a version.

**Holiday pay.** Rolled-up holiday pay for irregular-hours workers is 12.07% (5.6 ÷ 46.4) and became lawful for irregular-hours/part-year workers in April 2024. Showing "holiday pay earned: £46.02" is novel and cheap. **[Evidence]**

**Missing lines.** PAYE and NI are covered; pension (auto-enrolment minimum 8% total, 3% employer) and student loan (9% above threshold on plans 1/2/4/5, 6% postgraduate) are not — both materially change net pay for the core 20–35 audience. **[Opinion]** — date-stamp thresholds against GOV.UK and show that date in-app.

---

## 3. Savings & variable income

**Already built [Evidence].** Pots with targets, per-payday contributions, finish-date projections, a savings rate applied to net pay, and a dashboard focus pot. Mechanically this matches Monzo and Starling, without a bank connection.

**What banks add [Evidence].** Monzo's Salary Sorter splits a landing across pots on payday, and round-ups average around £100/year; Starling adds Split Payment and virtual cards. Plum, Chip and Moneybox add payday rules; friction is withdrawal delays, upsells, and badly-timed pulls causing bounced debits.

**What's missing is guidance [Opinion].** Five additions, all on-device:

- **Tax set-aside preset** — accountants advise sole traders to reserve 20–30% of *profit*, more in year one because of payments on account. One tap creates a pot with a % rule. **[Evidence]**
- **Payday split** — one screen distributing a landing across existing pots. Payday shows amounts; the user moves money in their bank.
- **Buffer health** — "your buffer covers 0.8 months of essentials; at your lowest recent month it lasts 23 days."
- **Sinking-fund presets** — MOT, Christmas, car service, union fees, each a pot with a target date.
- **Debt payoff order** — snowball vs avalanche on minimum payments.

**Hard rule:** never move money, never hold balances, never imply Payday is a savings provider — say transfers happen in the user's bank.

---

## 4. Notifications

**What people hate [Evidence].** Deputy's sharpest criticism is volume — *"CONSTANT push notifications… 2, 3, 4 times daily"*. Time Clock Wizard and Sling reviews cite *unreliable* reminders: noise when it doesn't matter, silence when it does. Budgeting-app retention analysis puts notification fatigue at around week six.

**Principles [Opinion].** One notification, one action. Quiet 22:00–07:00 by default, inferred from the user's pattern. Two scheduled pushes a day, maximum; everything else batches into a Sunday digest. Payday messages fire at a user-set time, never midnight.

**Copy examples** (no exclamation marks, no emoji, no guilt):

| Trigger | Copy |
|---|---|
| Shift tomorrow | `Tomorrow: 18:00–02:00 at The Crown. 8h, £99.20 est.` |
| Nothing logged yesterday | `Did you work yesterday? Tap to add it — 10 seconds.` |
| Payday in 2 days | `Payday Friday: £612.40 est. after tax. Buffer £150 short.` |
| Payslip entered | `Payslip saved. Payday found a £68.50 gap. See the 2 shifts.` |
| Buffer milestone | `Your buffer now covers 3 weeks of essentials. First time.` |
| Goal nearly done | `£40 to go on the MOT fund. One 4-hour shift covers it.` |
| Digest | `3 updates: 1 shift added, buffer +£32, payday in 6 days.` |
| Overtime nearby | `You're 2h from this week's overtime rate at Job 2.` |

**Ban:** "Don't forget to log your shift!", streak shaming, and anything triggered by a cron rather than an event.

---

## 5. Integrations

Ranked by evidence of demand, not novelty **[Opinion]**.

1. **Calendar export (ICS, one-way).** Sling's worst review: the *"inability to integrate your schedule with an external calendar makes Sling useless to a worker"*. Nurses and doctors want the rota in the calendar they share with family. No OAuth, no server, offline-safe. **Build first.**
2. **Widgets done properly.** When I Work users call the next-shift widget the app's best feature. Payday's Android widget needs cross-midnight handling fixed — the exact bug Hours Tracker users report.
3. **Google/Apple Wallet pass** — next shift plus period estimate. No permissions needed.
4. **Spreadsheet sync.** CSV exists; add opt-in one-way Google Sheets append.
5. **Open Banking.** Biggest gap vs Monzo/Emma/Snoop and the biggest threat to the privacy story. Optional isolated module only.
6. **HMRC / RTI / payroll exports.** Out of scope; deep-link to the HMRC app instead.
7. **Receipts / mileage / CIS.** Real sole-trader demand, different product and buyer. Partner or skip.
8. **Wearables, Alexa, voice.** No credible demand signal at acceptable maintenance cost.

---

## 6. Accessibility & mobile UX

**Context [Evidence].** Shift workers use phones in glare, with gloves, in noise, with a minute between tasks; guidance stresses large targets, readable labels, and never relying on sound alone. Hours Tracker reviewers complain a redesign hurt large-font users.

**Requirements [Opinion].**
- **One-handed flow:** log a shift without reaching the top of the screen.
- **Glove/sunlight mode:** high contrast, 48×48dp targets, no colour-only meaning for penalty badges.
- **Dynamic type to 200%** with no truncation of money or times, tested at 320px.
- **Screen readers announce money properly** ("ninety-nine pounds twenty").
- **Battery honesty:** no background location, no polling, no analytics SDK — and say so in the listing.
- **Conflict UX:** if two devices edit a shift, show both and let the user choose.

---

## 7. Trust & privacy

The privacy stance is an asset competitors can't copy without a rebuild.

- **Say it up front:** "No ads. No analytics. No account required." on first run, not in settings.
- **Local-first by default;** sync opt-in, revocable per device.
- **Biometric app lock,** plus optional per-job lock. **[Evidence]**
- **Export is a feature:** "Take your data" in the main menu; delete means delete, with in-app text stating what is removed locally and from sync.

---

## 8. Competitor vs Payday

| Capability | Hours Tracker | Deputy / When I Work / Sling | Monzo / Starling | Payday | Verdict |
|---|---|---|---|---|---|
| Overnight + DST-correct shifts | Partial (widget breaks) | Employer-side | n/a | **Have** | Differentiator |
| Penalty & overtime rules | Basic | Employer-set | n/a | **Have**, user-set | Differentiator |
| UK PAYE + NI, Scottish bands | No | No | No | **Have** | Differentiator |
| Multiple jobs, one dashboard | 3-job cap | No | No | **Have** | Differentiator |
| Fully offline | Partial | No | No | **Have** | Differentiator |
| Calendar export (ICS) | No | No | No | **Missing** | **Build** |
| Payslip comparison | No | No | No | **Partial** | Extend with reasons |
| Holiday pay accrual | No | Employer-side | No | **Missing** | **Build** |
| Pension / student loan | No | No | No | **Missing** | Build |
| Savings pots & goals | No | No | Best-in-class | **Have** | Parity, on-device |
| Ads | **Intrusive** | No | No | **None** | Differentiator |
| Account required | Optional | **Yes** | **Yes** | **No** | Differentiator |

---

## 9. Quick wins for v1.1

1. **Payslip gap explainer** — line breakdown plus "shifts that explain it", on top of the existing difference. **[Evidence]**
2. **Quiet hours, per-type toggles, two-a-day cap, Sunday digest.** **[Evidence]**
3. **Set-aside presets** — tax, holiday and sinking-fund templates for pots.
4. **Holiday pay accrual** at 12.07%, toggleable. **[Evidence]**
5. **"Take your data" in the main menu,** with a 90-day backup reminder.
6. **Overnight widget fix** and a "this week's earnings" variant; accessibility pass (200% type, contrast theme, screen-reader money labels).

## 10. Medium bets for v1.2

1. **ICS calendar export** with per-job feed and read-only family link. **[Evidence]**
2. **Pay-period forecast** (low/base/high) plus a "lowest month" stress test.
3. **Pension + student loan** in the net pay engine, dated thresholds.
4. **Google/Apple Wallet pass** per job.
5. **Sinking funds and debt payoff planner** (read-only).
6. **Payslip photo import** (on-device OCR of four numbers, images never stored), **per-job biometric lock** and **encrypted backup**.
7. **Live Activity / lock-screen earnings counter.** **[Evidence]**

## 11. Big bets / partnerships

1. **Open Banking, optional and isolated.** Unlocks "did the money land?" checks but needs an FCA-authorised partner; never in the core.
2. **Payroll / payslip verification partnership** — turns the estimate into evidence an adviser can act on.
3. **Union and workplace partnerships** — unions already handle unpaid-wage cases, and a branded evidence pack aligns incentives.
4. **HMRC deep links, not APIs** — a front door to pay accuracy without regulatory exposure.
5. **Sole-trader module** (mileage, receipts, CIS, Self Assessment) as a separate SKU, not a bolt-on.

---

## 12. Eight mock screens

**1. Shift Quick Log** — a shift in 10 seconds, one-handed. *UI:* bottom sheet, "Now"/"Custom", job chips, "copy last Tuesday", live estimate, one Save. *Why:* competitors' reviews complain about slow entry. **[Evidence]**

**2. Payslip Gap** — explains the difference already calculated. *UI:* existing actual-pay entry, then gross/tax/NI/net breakdown, ranked "shifts that explain £X", "Save as evidence". *Why:* the only screen answering "was I underpaid, and why?". **[Evidence]**

**3. Payday Split** — route this payday into existing pots. *UI:* one bar split across pots, drag handles with % and £, "apply to every payday", footer "Payday doesn't move money. You do." *Why:* Salary Sorter behaviour, no bank licence. **[Evidence]**

**4. Buffer Health** — volatility made visible. *UI:* gauge of weeks of essentials, "lowest recent month" marker, three-month sparkline, "add 1%". *Why:* earners are told to build a buffer but can't see it. **[Evidence]**

**5. Set-Aside Detail** — a pot that knows what it is for. *UI:* pot detail with a % rule ("25% of each payday"), holiday accrual in hours and £, "estimate only" chips. *Why:* sole traders are told to reserve 20–30% and most don't. **[Evidence]**

**6. Notification Control** — silence, configurable and visible. *UI:* per-type switches, 24-hour timeline, quiet-hours band, live copy preview. *Why:* spam is the top complaint about Deputy-class apps. **[Evidence]**

**7. Evidence Pack** — a dated record for a dispute. *UI:* date range, job filter, totals, anomaly list ("2 shifts with no matching pay"), PDF/CSV, "nothing leaves your device unless you share it". *Why:* unpaid-wage claims are rising and workers bring screenshots. **[Evidence]**

**8. Payday Morning** — the screen people open on payday. *UI:* net figure, expected-vs-received pill, three suggested allocations, next-payday countdown, buffer delta. *Why:* payday is the emotional peak and the natural moment to influence behaviour. **[Evidence]**

---

## Evidence notes

**Scheduling & timesheet apps**
- Hours Tracker App Store reviews — overnight widget breakage; duplicate-day, tax-rate edit, job passwords, daily emails, faster entry. https://apps.apple.com/us/app/hours-tracker-time-tracking/id336456412?see-all=reviews
- Hours Tracker Play — intrusive ads, 3-job/21-day limits, restore failures, removed time dial, geofence unreliability. https://play.google.com/store/apps/details?id=com.cribasoft.HoursTrackerFree.Android
- Deputy — freezes 13%, login 9%, notification spam 7%; *"haven't been able to view my timesheet in MONTHS"*; *"CONSTANT push notifications… 2, 3, 4 times daily"*. https://opportunitymarket.org/apps/deputy-shift-schedule-maker · https://www.trustpilot.com/review/deputy.com
- When I Work — widget and missed-clock-in nudges praised; clunky calendar, no copy/paste, 5-minute rounding criticised. https://wheniwork.com/blog/2025-highlights-the-biggest-when-i-work-updates
- Shiftbase — mobile near read-only, no week view, schedule vs logged-hours mismatches. https://unrubble.com/blog/shiftbase
- Sling — broken widget, failed Android notifications; *"inability to integrate your schedule with an external calendar makes Sling useless to a worker"*. https://justuseapp.com/en/app/922995624/sling-employee-scheduling-app/reviews
- Time Clock Wizard — no offline mode, missed punches, outages, unreliable reminders. https://connecteam.com/reviews/timeclockwizard

**UK pay accuracy**
- Wage rounding — *"lose multiple hours of pay"*. https://www.reddit.com/r/AskUK/comments/15ko2yu/what_is_an_acceptable_wage_rounding
- Wagestream hours mismatch. https://www.reddit.com/r/UKPersonalFinance/comments/1n0w54q/wagestream_messing_up_my_hours_or_not
- ACAS unpaid-wage cases up ~17%; 49% of hospitality workers report problems. https://www.bbc.co.uk/news/articles/cx2rv3899g8o
- HMRC app scope. https://www.gov.uk/guidance/download-the-hmrc-app
- Holiday pay 12.07%; rolled-up pay lawful since April 2024. https://payjar.app/uk/holiday-pay-calculator
- Tax set-aside 20–30% of profit; payments on account in year one. https://www.morethanaccountants.co.uk/knowledge-base/pay-sole-trader-much-put-aside-tax

**Variable income & savings**
- r/budget — lowest-month budgeting, buffer, percentage buckets. https://www.reddit.com/r/budget/comments/1slvmmo/budgeting_irregular_pay/
- YNAB — budget money you have; month ahead. https://www.ynab.com/guide/irregular-income
- Monzo — Pots, Salary Sorter, locked pots, round-ups ~£100/yr. https://www.forbes.com/uk/advisor/banking/monzo-review/
- Starling — Spaces, Split Payment, Round Up, virtual cards. https://starlingbank.com/features/spaces
- Plum/Chip/Moneybox — round-ups, payday rules, goals; withdrawal delays, upsells, badly-timed pulls. https://smart-pounds.com/plum-vs-chip-2026-ai-savings-app-uk
- Emma/Snoop — Open Banking insight plus subscription upsell. https://www.lovemoney.com/news/528886/budgeting-investing-apps-i-tried-out-sprive-emma-and-snoop

**Notifications, accessibility, demand**
- Notification fatigue by ~week six; day-30 finance-app retention 7–15%. https://www.financialaha.com/articles/why-budgeting-apps-fail-after-3-months/
- Shift workers use phones in glare, with gloves, in noise, with seconds to spare. https://koder.ai/blog/apps-shift-workers-shared-devices
- Lock-screen live earnings and calendar-export requests. https://www.reddit.com/r/ProductivityApps/comments/1sc96qw/new_track_your_shifts_in_realtime_free_simple_no
- Sole-trader receipt/mileage/CIS demand (why it stays out of the core). https://pocketreceipt.co.uk/
