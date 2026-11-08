# Getnayi → Google Play via TWA (Trusted Web Activity)

Turn the existing PWA into a Play Store app without rebuilding the app.
The Android wrapper simply opens `https://www.getnayi.com` full-screen.

## Repo pieces included

| Path | What |
|---|---|
| `public/.well-known/assetlinks.json` | Domain↔app verification (fill fingerprint, then deploy) |
| `scripts/twa-assetlinks.mjs` | Fills assetlinks.json from the signing-cert fingerprint |
| `twa/twa-manifest.json` | Bubblewrap config (package `com.getnayi.android`) |
| `twa/listing/` | Play listing assets (icon + feature-graphic placeholder) |
| `twa/README.md` | This runbook |

---

## 1. Prerequisites (one-time, on your Windows machine)

- **JDK 17** — https://adoptium.net (install, set `JAVA_HOME`)
- **Android SDK** — install Android Studio (or SDK cmdline-tools only)
  - After install, set `ANDROID_HOME` (e.g. `C:\Android\Sdk`)
- **Node.js** (already have)
- **Bubblewrap CLI** (Chrome team):
  ```powershell
  npm i -g @bubblewrap/cli
  ```

Verify:
```powershell
bubblewrap --version
java -version
echo $env:ANDROID_HOME
```

## 2. Create the signing key (keep it safe!)

```powershell
mkdir C:\Users\venug\android-key
keytool -genkeypair -v -keystore C:\Users\venug\android-key\android.keystore `
  -alias getnayi -keyalg RSA -keysize 2048 -validity 10000 `
  -storepass <STRONG_PASSWORD> -keypass <STRONG_PASSWORD>
```

Get the certificate fingerprint::

```powershell
keytool -list -v -keystore C:\Users\venug\android-key\android.keystore -alias getnayi
```
Copy the line that starts with `SHA256:`. It looks like:
`SHA256: AA:BB:CC:...:ZZ`

## 3. Point the domain verification at the real fingerprint

```powershell
node scripts/twa-assetlinks.mjs com.getnayi.android "AA:BB:CC:...:ZZ"
```
This rewrites `public/.well-known/assetlinks.json` with the base64 fingerprint.
Deploy the site, then confirm it's public:

```powershell
curl.exe -s https://www.getnayi.com/.well-known/assetlinks.json
```
You should see the JSON with your fingerprint and **no** `REPLACE_WITH...` text.

> If `www.getnayi.com` is the only host the app uses, this file at the Apex
> (`getnayi.com/.well-known/assetlinks.json`) is also required — copy the same
> file there too (or add a redirect). Both hosts must serve it.

## 4. Generate the Android project

```powershell
cd twa
bubblewrap init --manifest twa-manifest.json
bubblewrap build
```
- `bubblewrap init` generates `android/` project files.
- `bubblewrap build` produces `app-release-signed.apk` under `twa/android/app/build/outputs/apk/release/`.
- If `bubblewrap init` complains about the manifest, double-check `host` is
  `www.getnayi.com` and the icon URLs are publicly reachable (they are on the
  deployed site).

Signing note: the config's `signingKey.path` is relative to the `twa/`
folder — place the keystore at `twa/../android-key/android.keystore`
(we used `android-key/` at repo root level next to `twa/`).

## 5. Upload to Play Console (on your Google Play account)

1. Create a **new app** → name "Getnayi", default language English, app or game → App.
2. **Set up your app → App access**: All requests are authorized? → Yes.
3. **Store listing** → upload from `twa/listing/`:
   - Icon → `icon-512.png`
   - Feature graphic → recrop `feature-graphic-placeholder.png` to **1024×500**
   - Phone screenshots → real screenshots from an Android device (min 320px width)
   - Short description (80 chars):
     > Watch real product videos, then shop what you discover.
   - Full description: use the About-page copy (see `src/app/(main)/about`)
4. **Content rating** questionnaire.
5. **Data safety** form:
   - App collects: email (account), video/photos (uploads), analytics (optional)
   - Data shared: none sold; analytics shared only with consent
6. **Privacy policy URL**: `https://www.getnayi.com/privacy`
7. **Production → Create release** → upload `app-release-signed.apk`.
8. Review → roll out.

## 6. Test before publishing (do this first)

- Install the APK on a real Android phone:
  ```powershell
  adb install twa/android/app/build/outputs/apk/release/app-release-signed.apk
  ```
- Open the app → it should launch full-screen into Getnayi.
- Test: feed scroll, video playback, login, upload, push permission prompt,
  `Share → Getnayi` (share target).
- Verify the URL bar never appears.

## 7. Updating later

- Fix content on the website → deploy → the app is automatically updated
  (no new APK needed for content/copy).
- Only when you change the wrapper itself or the signing identity do you need
  a new APK + Play release.

## Common gotchas

- **assetlinks 404/no match**: re-check the fingerprint format (base64, no
  colons) and that the file is live on the exact host.
- **Signing**: keep the keystore + password forever; losing it means the app
  can never be updated on Play.
- **Min SDK**: Bubblewrap defaults are fine (Chrome always present on modern
  Android).
- **TWA still "web"**: performance = your website's performance. If later a
  true-native app is wanted, this wrapper doesn't block that path.
