# Building Payday

## Windows

```bash
npm install
npm run electron:build
```

Outputs in `release/`:

- `Payday-Setup-1.1.0.exe` — installer (per-user, choose install folder)
- `Payday-Portable-1.1.0.exe` — single-file portable build
- `win-unpacked/Payday.exe` — unpacked app for debugging

Uninstalling the installed app also removes `%APPDATA%\Payday`, including jobs,
shifts, settings and local backups. Export a JSON backup first if you may
reinstall. In-place upgrades keep the data; only a real uninstall deletes it.
The portable build has no uninstaller: wipe data first from **Settings →
Privacy & data**, then delete the `.exe`.

## Android

The generated Android project lives in `android/`. A signed APK is built with:

```bash
npm run android:apk
```

That runs the web build, `cap sync android`, then Gradle `assembleRelease`. The result is copied to:

- `release/Payday-Android-1.1.0.apk` — signed release APK
- `release/Payday-Android-1.1.0-debug.apk` — debug APK (when present)

For Google Play, build the app bundle instead with `npm run android:bundle`
(or `build-apk.bat bundleRelease` from `android/`). It is signed with the same
key and copied to `release/Payday-Android-1.1.0.aab`, which is the file the
Play Console accepts. See [`STORE.md`](STORE.md) for the listing checklist.

### Toolchain on this machine

`android/build-apk.bat` uses the portable toolchain installed at:

- JDK 21: `%LOCALAPPDATA%\PaydayToolchain\jdk21\jdk-21.0.13.1+2`
- Android SDK: `%LOCALAPPDATA%\PaydayToolchain\android-sdk`

Override `JAVA_HOME` / `ANDROID_HOME` to use a normal Android Studio install. The SDK needs Build Tools `35.0.0` (AGP default) and `36.0.0`, plus platform `android-36`.

`android/payday-mirror.init.gradle` points Gradle at Google's `redirector.gvt1.com` CDN because `dl.google.com` is unreachable on this network. It is injected by `build-apk.bat`; remove that flag on networks where `dl.google.com` works normally.

### Signing key

The release APK is signed with a locally generated key:

- Keystore: `android/payday-release.keystore`
- Credentials: `android/keystore.properties`
- Alias: `payday`

Keep both files somewhere safe. Android only accepts updates to an installed app when they are signed with the same key. Both files are ignored by Git.

To install on a phone, copy `Payday-Android-1.1.0.apk` across and allow "Install unknown apps" for the file manager or browser you use to open it.

## Optional sync and Google sign-in

The app is fully offline by default. To turn on cross-device sync:

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql). It creates `payday_records` with row-level security so each account only sees its own rows.
3. Copy `.env.example` to `.env.local` and fill in the project URL and anon key:

   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR-ANON-KEY
   ```

4. In **Authentication → URL Configuration**, add these redirect URLs:
   - Android: `com.payday.app://login-callback`
   - Windows desktop: `payday://login-callback`
   - Web: the address the web build is served from, e.g. `https://your-site.example/`

5. Google sign-in:
   - Create an OAuth client in Google Cloud Console (type **Web application**).
   - Add `https://YOUR-PROJECT.supabase.co/auth/v1/callback` as an authorised redirect URI.
   - Put the client ID and secret into **Authentication → Providers → Google** in Supabase and enable the provider.

6. Rebuild. Both APKs and both Windows installers pick up `.env.local` at build time.

Email/password sign-up works without any Google setup. Accounts created on Android are normal Supabase accounts, so the same email works on desktop.

Notes:

- The APK uses a custom scheme for the OAuth return leg, so the app switches back to itself after the Google page. Windows registers `payday://` when installed and passes the link to the running app.
- Without the two environment values the Account section says sync is not configured, and every feature still works locally.
- Sync is last-write-wins per record, with tombstones so deletions propagate. Signing out never deletes local data.
- `supabase/schema.sql` also defines `delete_my_account()`, which powers **Settings → Privacy & data → Delete account**. Run the whole file, not just the table section.
- Set `VITE_PRIVACY_URL` and `VITE_PRIVACY_CONTACT` (see `.env.example`) so the in-app privacy notice links to a hosted policy and shows a support address.

## Verification

```bash
npm test             # 70 unit tests (DST, overnight, penalties, tax, pay periods)
npm run typecheck
npm run build
npm run preview -- --port 4173 --strictPort   # in another terminal
npm run smoke        # browser flow at 320–1440 px + data wipe
node scripts/electron-check.mjs               # after launching with --remote-debugging-port=9222
```

`scripts/smoke.mjs` writes screenshots to `screenshots/`. The Electron check
expects `release/win-unpacked/Payday.exe --remote-debugging-port=9222` to be
running.

## Privacy and store paperwork

- [`PRIVACY.md`](PRIVACY.md) — host this and point `VITE_PRIVACY_URL` at it.
- [`STORE.md`](STORE.md) — Play Console answers, data-safety mapping, asset sizes and versioning.

