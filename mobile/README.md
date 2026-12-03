# Hearth on Google Play and the App Store

Everything needed to publish Hearth as a store app.

- **Android (Google Play):** a [Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity). The app opens Hearth in Chrome itself, full screen, so it behaves exactly like the website. Updates to the website reach the app straight away. It's built with Google's Bubblewrap, and the package is about 1 MB.
- **iPhone (App Store):** a [Capacitor](https://capacitorjs.com) app with Hearth's files inside, including the speech pack. Private listening works from the first minute, with no download. A few things go through iOS instead of the browser:
  - sharing and saving files;
  - the daily bedtime reminder, as a notification.

## What's here

| Path | What it is |
|---|---|
| `app.json` | The apps' identity: package ID, names, version, the site's address, the Android key fingerprints, and the release channel. |
| `android/generate.mjs` | Writes the Android project (`android/project`) from `app.json` and the app's web manifest. |
| `android/build.sh` | Builds and signs `android/out/hearth.aab` (for Google Play) and `hearth.apk` (for test phones). |
| `ios/` | The iPhone app. `build-web.mjs` assembles the app's files, `configure.mjs` applies Apple's settings, and `ios/App` is the Xcode project. |
| `store/` | Listing text (`listing.md`), answers for the store forms (`answers.md`), screenshots, the icon and the feature graphic. |
| `../.github/workflows/` | `android-app.yml` and `ios-app.yml` build both apps on GitHub, only when you start them. No Mac needed. |
| `render-art.mjs`, `store-shots.mjs` | Regenerate the artwork and screenshots. |

## 1. Decide these first: they're permanent

1. **Package ID** (`packageId` in `app.json`, now `org.hearthreading.app`). It's the app's ID on both stores and **can never change** after the first upload. If you own a domain, the usual form is that domain backwards, for example `com.yourdomain.hearth`.
2. **The website's permanent address** (`siteUrl`), for example `https://hearth.app`.
   - The Android app is tied to this address.
   - The iPhone app links to its privacy policy and help pages.
   - A `*.vercel.app` address works, but your own domain is better: if you ever move hosts, the app keeps working.
3. **Store accounts:**
   - **Google Play Console:** a one-time $25 fee.
     - *Personal* accounts must run a closed test with **at least 12 testers for 14 days** before going public.
     - *Organization* accounts skip that rule, but need a D-U-N-S number (free, takes a few days).
   - **Apple Developer Program:** $99 a year. Organizations also need a D-U-N-S number.
4. **The legal name** that will appear as the developer. Have someone qualified read `/privacy-policy/` before the public launch.

## 2. Android: Google Play

**Once:**

1. **Set the address and publish.** Put the site's address in `app.json` (`siteUrl`). Rebuild and deploy the website (`node site/build.mjs`, then push).
2. **Make your upload key** on your own computer, and **keep a backup somewhere safe**: losing it makes updates hard.
   ```bash
   keytool -genkeypair -v -keystore upload.keystore -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
   Never commit it: the repository is public. `.gitignore` already refuses `*.keystore`.
3. **Build** the app, in either of these ways:
   - **On GitHub (no Android tools needed):**
     1. Add these repository secrets under *Settings → Secrets and variables → Actions*:
        - `HEARTH_KEYSTORE_BASE64`, the output of `base64 -w0 upload.keystore`;
        - `HEARTH_KEYSTORE_PASSWORD`;
        - `HEARTH_KEY_PASSWORD`;
        - `HEARTH_KEY_ALIAS` (`upload`).
     2. Open *Actions → Android app (Google Play) → Run workflow*.
     3. Download `hearth.aab` from the run's artifacts.
   - **On your computer** (Java 17+ and the Android SDK):
     ```bash
     cd mobile && npm ci && node android/generate.mjs
     HEARTH_KEYSTORE=/path/upload.keystore HEARTH_KEYSTORE_PASSWORD=… ANDROID_HOME=… bash android/build.sh
     ```
4. **Create the app in Play Console:**
   1. Fill in the store listing from `store/listing.md`, with the screenshots, `store/icon-512.png` and `store/feature-graphic.png`.
   2. Fill in *App content* from `store/answers.md`.
   3. Upload `hearth.aab` to **Internal testing**, then **Closed testing**.
5. **Let the app open full screen.**
   1. In Play Console, go to *Test and release → App integrity → App signing*.
   2. Copy the **SHA-256 of the app signing key**, and of your **upload key**.
   3. Add both to `androidCertSha256` in `app.json`.
   4. Rebuild and deploy the website. It now publishes `/.well-known/assetlinks.json`.

   Until then, the app works but shows a small browser bar at the top.

**Every update:**
- **Website changes:** Android picks them up by itself. Nothing to do.
- **App changes** (name, icon, colours, a new Android version): add 1 to `versionCode` (and update `versionName`) in `app.json`, rebuild, and upload.

## 3. iPhone: App Store

**Once:**

1. In the Apple Developer site, create the identifier `org.hearthreading.app` (*Certificates, Identifiers & Profiles → Identifiers*).
2. In **App Store Connect**, create the app with that bundle ID.
3. Create an **App Store Connect API key** with the *App Manager* role (*Users and Access → Integrations*).
4. Add these repository secrets:
   - `APPLE_TEAM_ID`;
   - `ASC_KEY_ID`;
   - `ASC_ISSUER_ID`;
   - `ASC_KEY_P8_BASE64` (`base64 -i AuthKey_XXXX.p8`).

**Build and send to TestFlight**, in either of these ways:
- **On GitHub (no Mac needed):** open *Actions → iPhone app (App Store) → Run workflow*. It builds, signs and uploads. The build appears in TestFlight a few minutes later.
- **On a Mac with Xcode:**
  ```bash
  cd mobile/ios && npm ci && node build-web.mjs && npx cap sync ios && node configure.mjs && npx cap open ios
  ```
  Then choose your team under *Signing & Capabilities*, and use *Product → Archive → Distribute*.

**Then:**
1. Test with TestFlight. External testers need a short Beta App Review.
2. Fill in the App Store listing from `store/listing.md` and the screenshots in `store/screenshots/ios/`.
3. Fill in *App Privacy* and the age rating from `store/answers.md`, and paste the reviewer notes.
4. Submit for review.

**Every update:**
1. Add 1 to `versionCode` (and update `versionName`) in `app.json`.
2. Run the workflow again.

The iPhone app carries its own copy of the app's files, so website changes reach it only through a new build.

## 4. The public launch

Apple doesn't allow "test" or "beta" versions on the App Store (that's what TestFlight is for), and Hearth currently says "Test version". For the public launch:

1. Set `"channel": "release"` in `app.json`. This hides the "Test version" label. The tester check-in then only appears for people who came through a tester link.
2. Rebuild and deploy the website. Android follows straight away.
3. Build a new iPhone version.

## What has been checked, and what hasn't

**Checked:**
- The Android app builds and signs: Android API 36, as Google Play requires; package `org.hearthreading.app`; no permissions of its own.
- The website publishes the Android verification file once the fingerprints are added.
- The iPhone project generates and its settings files are valid: microphone text, privacy manifest, iPhone-only, portrait. The app's files assemble with the speech pack inside.
- The store texts fit every limit.
- The screenshots come from the real app.

**Not checked yet**, because this work was done on a Linux machine with no phone:
- the iPhone build itself, which needs Xcode, so the GitHub workflow or a Mac;
- either app on a real phone.

Test these first:
- private listening in the iPhone app (the speech engine running inside it);
- sharing a sound file and the bedtime reminder on iPhone;
- the Android app opening full screen once `assetlinks.json` is live.
