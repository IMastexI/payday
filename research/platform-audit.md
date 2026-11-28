# Payday platform audit: Android and Windows

**Scope:** the repository at version `0.1.0` (Capacitor 8.6.3, Electron 45.5.0, target/compile SDK 36, minSdk 24), reviewed 28 November 2026. This checks what the store, the OS and the user will demand — and separates "will be rejected" from "will be disliked".

## 1. What the build actually is

| Area | Reality in the repo | Consequence |
|---|---|---|
| Android targeting | target/compile SDK 36, minSdk 24 | Already complies with Play's API 36 rule (in force since 31 Aug 2026). |
| Permissions | `INTERNET`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED` | Small list, but exact alarms are mishandled (2.3). |
| Backup | `allowBackup="false"` | No cloud backup. Privacy-positive, data-loss-negative. |
| Persistence | Zustand into IndexedDB via `idb-keyval`; no `storage.persist()` | Best-effort storage that can be evicted. |
| Navigation | Six bottom-nav items incl. "More" | Breaks Material 3's 3–5 rule. |
| Desktop | NSIS + portable, `deleteAppDataOnUninstall: true`, unsigned, no updater | Uninstall destroys data; SmartScreen warns. |
| Sync | Optional Supabase email/password + `delete_my_account()` | Creates data-controller and account-deletion duties. |

## 2. Google Play: what actually blocks submission

### 2.1 Target API and native alignment

API 36 is satisfied. The 16 KB page-size rule bites on **1 February 2027** for API 35+ apps shipping native code; Java/Kotlin-only apps comply by default. Capacitor's runtime is Java/Kotlin, so Payday is probably clean — prove it with APK Analyzer rather than assume it. An hour, not a sprint.

### 2.2 Declarations that cause silent rejections

1. **Financial features.** Required for every app since 31 August 2023. Payday is a calculator, not a lender or wallet: certify "no financial features", and don't describe it as banking or wage-advance software.
2. **Data safety.** If the build has Supabase keys, it transmits email and user-entered earnings off-device. Declare both, encrypted in transit, optional, deletable. A "we collect nothing" form would be false in that build; strip sync from the Play variant if you want that claim.
3. **Account deletion.** Sign-up exists, so Play requires an in-app path (present: Settings → Privacy & data) **and** a public web link usable without signing in. Test it in a private window.
4. **Privacy policy.** The October 2026 refresh requires a Console link *and* an in-app link. Also name Supabase as a processor and state retention.

A **personal developer account created after 13 November 2023** must also run a closed test with 12 testers for 14 continuous days. That is a calendar blocker, not a code one.

### 2.3 Exact alarms are over-permissioned and currently broken

`SCHEDULE_EXACT_ALARM` is declared, but on Android 14+ it is denied by default for most apps. Nothing checks whether Payday can schedule exact alarms. `syncNativeReminders()` schedules with `allowWhileIdle: true` and swallows failure in `.catch(() => {})` — so the toggle looks on, schedules nothing, and says nothing.

- Gate scheduling on Capacitor's exact-alarm settings check; if unavailable, schedule an **inexact** reminder. A payday heads-up does not need second precision.
- Add a Settings row that opens the system special-access screen, with a plain explanation.
- Do not switch to `USE_EXACT_ALARM`; Play restricts it to alarm/timer/calendar apps.
- Request `POST_NOTIFICATIONS` after the user enables a reminder, not at launch.

Reminders are also one-shot: if the user never reopens the app, tomorrow's nudge never exists. Schedule a rolling 14-day window, or stop advertising reminders as reliable.

## 3. Android UX

**Edge-to-edge is mandatory.** With target 36, `setOverlaysWebView({ overlay: false })` and `setBackgroundColor()` are no-ops — Capacitor documents this for Android 15+. `initNativeShell()` still calls both. The CSS already has `min-h-dvh`, `env(safe-area-inset-*)` and `viewport-fit=cover`, so the layout is close; remove the dead calls, verify insets on WebView below 140 (where `env()` is wrong), and use Capacitor 8's `SystemBars` for icon style.

**Predictive back.** Android 16 stops dispatching `onBackPressed`/`KEYCODE_BACK` for target-36 apps. Capacitor's App plugin uses `OnBackPressedCallback`, so back still works, but the system animation is suppressed while its handler is installed. Test editor and onboarding on an Android 16 device; opt out at application level only as a stopgap.

**Six destinations.** Material 3 allows three to five, and calls for a rail above 600 dp. Six items get cramped at 200% font scale, and "More" opens a page containing only Settings. Move Settings to a top-bar overflow, leaving five. On tablets and foldables switch to a navigation rail at ≥600 dp; let the desktop sidebar collapse.

**Text scaling.** Android 14+ scales non-linearly to 200%. Test the pay table, period header and nav at maximum size. Fixed-height rows and `text-[11px]` labels are the likely breakages.

**Widget.** The 4×2 widget has a fixed layout, a 30-minute update period and a preview identical to the live layout. Add 2×2 and 4×4 variants with `previewLayout`, and deep-link the whole widget to the shift editor.

**Splash.** `AppTheme.NoActionBarLaunch` sets only `android:background` on `Theme.SplashScreen`; icon and post-splash theme are unset, and `installSplashScreen()` is never called. On Android 12+ that means a default icon and a flash.

## 4. Windows distribution

There is no `win.sign` configuration and no `publish` block, so unless a certificate is supplied out-of-band the installer ships unsigned: SmartScreen shows "Windows protected your PC", and Smart App Control may block it outright. EV certificates no longer bypass this — Microsoft removed that behaviour in 2024. Azure Artifact Signing (~$9.99/month; US/Canada individuals, organisations in US, Canada, EU, UK) or an OV certificate builds publisher reputation across signed releases. Budget weeks, not days.

Three more issues:

- **`deleteAppDataOnUninstall: true` deletes the user's entire shift history on uninstall.** Wrong default for an app whose promise is "your data stays yours". Remove it; add an explicit in-app erase.
- **No auto-update.** `nsis` supports differential updates via `electron-updater` plus a `publish` provider, but without signing, update integrity is unverifiable. Sign first, then update.
- **Portable expectations.** Portable users expect data beside the executable; Payday writes to `%APPDATA%\Payday`. Say so on the download page.

The security basics are right: `contextIsolation`, `sandbox`, single-instance lock, external links via the browser, saved window state.

## 5. Local-data trust is the real product risk

IndexedDB is best-effort: Chromium may evict an entire origin under storage pressure without warning. `navigator.storage.persist()` exists for exactly this case and is never called. On Android, "Clear storage" or uninstall removes everything, and `allowBackup="false"` means there is no cloud copy; on Windows, uninstall currently deletes the folder.

Minimum credible package:

1. Call `navigator.storage.persist()` at startup and show the result in Settings ("Protected from automatic cleanup: yes/no").
2. Keep a rolling local snapshot (e.g. seven daily JSON exports) so a bad write is recoverable.
3. Prompt for an export after N shifts or 30 days, using the existing validated backup format.
4. Make restore discoverable before first run, not only after disaster.
5. State plainly: no cloud backup, uninstall deletes data, export *is* the backup.

The validated JSON backup is a genuine strength — most indie trackers have no restore path. It just needs to be louder than the risk.

## 6. Accessibility: quick wins, then structure

Foundations are better than average: `lang="en"`, `aria-current`, visible focus rings, `prefers-reduced-motion`, safe-area padding. The gaps are specific:

- **Touch targets.** WCAG 2.2 AA requires 24×24 CSS px (2.5.8); Android recommends 48 dp. The toast dismiss is a bare 15 px icon (well under 24), and Undo lands at roughly 24 px — legal by coincidence, far below Android's 48 dp. Give both `min-h-11 min-w-11`.
- **Status messages.** Toasts lack `role="status"`/`aria-live`, so "Shift deleted — Undo" is silent to TalkBack. The 6.5-second timeout is otherwise fine.
- **Contrast.** `text-muted/70` placeholders compute to roughly **3.4:1** on the dark surface, below 4.5:1. Accent `#8B7CF6` on white is about **3.3:1** — fine for icons, not body text.
- **Focus not obscured (2.4.11).** The fixed nav and FAB sit over content; `pb-32` helps, but check focused fields with the keyboard open, and add a desktop skip link.
- **Accessible auth (3.3.8).** Supabase sign-in must allow paste and password managers: `autocomplete="email"`/`current-password`, never block paste.
- **Charts (1.4.1).** The earnings/hours toggle changes meaning without changing the axis title. Add direct value labels, an axis label, and a "View as table" switch. Never signal over/under budget with red/green alone.
- **Dragging (2.5.7).** Any reorder needs up/down buttons as an alternative.
- **Resize text (1.4.4).** Test Android at 200% font and Windows at 200% scaling.

## 7. Monetisation without one-star reviews

No billing SDK is present, so a paid unlock needs work on both platforms. Android digital goods must use Google Play Billing; you cannot link Android users to an external checkout. Windows can use Stripe/Paddle/Lemon Squeezy. Treat them as separate SKUs.

The least-resented model here is a **one-off Pro unlock** (multiple jobs, unlimited history, widget themes, advanced overtime), with free users keeping unlimited shifts for one job, full export and all data. Rules:

- Never paywall export, backup or restore. Holding someone's own data hostage is the fastest route to a one-star review.
- No ads in a pay app; an ad beside someone's earnings reads as predatory.
- No subscription without a recurring server cost — there isn't one; sync is optional.
- One-time products can be Family Library eligible, but eligibility is configured per product. Don't promise it in copy until enabled.

## 8. Prioritised checklist

| # | Requirement | Status / assumption | Action | Effort |
|---|---|---|---|---|
| P0 | Target API 36 | Met | Keep; recheck each August | — |
| P0 | Data safety form | Likely inaccurate if sync ships | Declare email + financial info, or strip sync | 2 h |
| P0 | Privacy policy in-app | Policy exists; link unverified | Add to Settings, test logged out | 1 h |
| P0 | Account deletion | In-app path exists | Publish no-login web URL | 2 h |
| P0 | Financial features | Unconfirmed | Certify "no financial features" | 20 min |
| P0 | Exact alarms | Broken; errors swallowed | Capability check + inexact fallback | 4 h |
| P0 | Windows signing | Absent | Azure Artifact Signing or OV cert | 1–2 days |
| P0 | Uninstall data loss | Deletes app data | Remove flag; add in-app erase | 30 min |
| P1 | Storage persistence | No `persist()` | Request at startup; show status | 2 h |
| P1 | Six nav items | Six incl. "More" | Move Settings to overflow | 3 h |
| P1 | Edge-to-edge no-ops | Dead status-bar calls | Remove; verify insets | 2 h |
| P1 | Toast accessibility | No live region; tiny target | `role="status"`, 44 px targets | 2 h |
| P1 | Placeholder contrast | ~3.4:1 | Use full `--muted` | 15 min |
| P1 | Predictive back | Unverified | Test; opt out or adopt gestures | 4 h |
| P2 | Tablet layout | No rail | Rail at ≥600 dp; two-pane pay | 2–3 days |
| P2 | Widget variants | Fixed 4×2 | Add sizes, previews, deep link | 1 day |
| P2 | Splash | Incomplete | Icon, background, post theme | 2 h |
| P2 | Auto-update | None | Add after signing | 1 day |
| P2 | 16 KB check | Probably compliant | APK Analyzer | 1 h |
| P2 | Chart table view | Absent | Toggle + direct labels | 4 h |
| P3 | System theme | Dark/light only | Add "System" option | 3 h |
| P3 | Skip link | Absent | Desktop skip-to-content | 30 min |

## 9. Blockers vs nice-to-haves

**Blockers:** policy declarations and privacy link; account-deletion URL; exact-alarm handling; signing and the uninstall data-loss default; the 12-tester gate if the account is new. The six-item nav and missing persistence won't block review, but they produce refunds and one-star reviews — worse.

**Nice-to-haves:** tablet rail and two-pane layouts, widget family, splash polish, system theme, chart table view, auto-update, MSIX/Store packaging if SmartScreen friction proves expensive.

## 10. Six screens worth mocking

1. **Permission ladder (Android onboarding).** Contextual steps for notifications, precise reminders and battery optimisation, each with "Not now" and a stated consequence. Ends with "Reminders may arrive late" rather than silence.
2. **"Your data on this device" panel.** Persistence status, last export, days since backup, restore, erase. One screen answering the only question a pay-tracker user has.
3. **Tablet/foldable pay workspace.** Rail left, period list middle, detail right; collapses to one column below 600 dp.
4. **Windows "Payday desk".** Resizable split view, Import/Export/Check for updates menu, `Ctrl+N` and `Ctrl+F`, visible "saved locally" indicator.
5. **Responsive widget family.** 2×2 countdown, 4×2 period-so-far, 4×4 period + goal + quick log. Distinct previews and tap targets.
6. **Accessible chart card.** Explicit axis title, direct value labels, pattern/border differentiation, and "View as table" for TalkBack and keyboard users.

## Sources

- Play target API requirements — <https://support.google.com/googleplay/android-developer/answer/11926878>
- 16 KB page sizes — <https://developer.android.com/guide/practices/page-sizes>
- Financial features declaration — <https://support.google.com/googleplay/android-developer/answer/13849271>
- Data safety — <https://support.google.com/googleplay/android-developer/answer/10787469>
- Account deletion — <https://support.google.com/googleplay/android-developer/answer/13327111>
- New personal account testing — <https://support.google.com/googleplay/android-developer/answer/14151465>
- Android 16 behaviour changes — <https://developer.android.com/about/versions/16/behavior-changes-16>
- Capacitor Status Bar, Android 16 — <https://capacitorjs.com/docs/apis/status-bar>
- Capacitor edge-to-edge guide — <https://capawesome.io/blog/capacitor-edge-to-edge-and-safe-areas-guide/>
- Capacitor App plugin — <https://capacitorjs.com/docs/apis/app>
- Material 3 navigation bar — <https://m3.material.io/components/navigation-bar/guidelines>
- Material 3 navigation rail — <https://m3.material.io/components/navigation-rail/guidelines>
- Android touch targets — <https://support.google.com/accessibility/android/answer/7101858>
- Android 14 font scaling — <https://developer.android.com/about/versions/14/features>
- WCAG 2.2 — <https://www.w3.org/TR/WCAG22/>
- Understanding 2.5.8 — <https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum>
- Accessible charts — <https://www.section508.gov/create/making-color-usage-accessible/>
- Storage eviction — <https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria>
- Persistent storage — <https://web.dev/articles/persistent-storage>
- Electron code signing — <https://www.electronjs.org/docs/latest/tutorial/code-signing>
- Microsoft signing options — <https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options>
- SmartScreen reputation — <https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation>
- Play Billing one-time products — <https://developer.android.com/google/play/billing/one-time-products>
