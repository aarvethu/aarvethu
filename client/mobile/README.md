# AARVETHU mobile

Student-only bare React Native 0.76.9 client. It mirrors the student shell and
route contracts of `client/web`; see `docs/mobile-architecture.md` for the
temporary fixture exception and the required gateway cutover.

## Run

```sh
npm install
npm run typecheck
npm run lint
npm test -- --runInBand
node scripts/bundle-budget.js   # report the Release JS bundle (baseline 2332 KB)
npm run android
# or: npm run ios
```

Set `MOBILE_BUNDLE_BUDGET_KB` to make the bundle step fail on a regression.

Firebase Phone Auth reads `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`,
`FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`
and `FIREBASE_APP_ID` from `client/mobile/.env` (gitignored) or the shell. These
are public Web-app identifiers, never secrets. CI reads the same names from
repository Variables. Register an Android app (`com.aarvethu.student`) and the iOS
bundle in Firebase Console, enable Authentication → Phone, and add the Android
SHA-1/SHA-256 fingerprints before testing on a device.

**Android Firebase app descriptor.** Download the Android `google-services.json`
from Firebase → Project settings → Your apps → Android app
(`com.aarvethu.student`) and save it at
`client/mobile/android/app/google-services.json`. It is **gitignored** — it is
per-environment and must be provided by CI/secrets, never committed. The app
currently initialises Firebase from JS via `scripts/configure.js` + `mobileConfig`
(the `.env` values above), so this file is the native descriptor Firebase tooling
uses when the `google-services` Gradle plugin is enabled; keeping it in place lets
a native build pick up the same project without code changes. The tracked
`applicationId` must match the descriptor's `package_name`.

Google sign-in reads `AARVETHU_GOOGLE_AUTH_ENABLED`,
`AARVETHU_GOOGLE_SERVER_CLIENT_ID` (the **Web** OAuth client, i.e. the ID-token
audience), `AARVETHU_GOOGLE_ANDROID_CLIENT_ID` and
`AARVETHU_GOOGLE_IOS_CLIENT_ID` from the same `.env`/shell and writes
`mobileConfig.googleAuth`. The app only reaches the real flow when
`AARVETHU_GOOGLE_AUTH_ENABLED=true`; otherwise the mock sandbox returns a
deterministic credential.

**Where to get the client IDs.** GCP Console (`console.cloud.google.com`) → the
project that owns the Firebase app (its number matches the Android client ID
prefix / `messagingSenderId`) → **APIs & Services → Credentials → OAuth 2.0
Client IDs**:

- **Web application** client → its *Client ID* is `AARVETHU_GOOGLE_SERVER_CLIENT_ID`.
  Create one (Create Credentials → OAuth client ID → Web application) if absent,
  and add every `/login` origin under Authorized JavaScript origins.
- **Android** client → package `com.aarvethu.student` + the signing SHA-1; its
  *Client ID* is `AARVETHU_GOOGLE_ANDROID_CLIENT_ID`.

The app posts the native ID token to the web client's `/api/auth/google/mint`
bridge, so the Vercel `NEXT_PUBLIC_GOOGLE_CLIENT_IDS` list must include the
Android and iOS client IDs too. CI reads the same names from repository
Variables (`.github/workflows/mobile-ci.yml`).
On iOS, register the reversed iOS client ID as a URL scheme in `Info.plist` (and
`GIDClientID` for the fallback) so `GIDSignIn` can complete its redirect; Android
Credential Manager needs no manifest entry beyond the Play Services auth artifact.

## Build an APK

State the intent first — development and production APKs are mutually exclusive
(see `../../docs/mobile-architecture.md` §7.1). **CI is the only build path**
(user-directed 2026-10-30): never run `./gradlew` locally. Every APK/AAB is
produced by `.github/workflows/mobile-ci.yml`; download the artifact from the
Actions run.

- **Development (Metro):** the `android-debug` job builds `assembleDebug` and
  uploads `aarvethu-student-debug-apk`. Per-ABI splits mean the artifact holds
  four APKs — pick `arm64-v8a` for a physical device or `x86_64` for an emulator.
  The APK ships no JS bundle and asks Metro for it at launch:
  1. Download the artifact from the latest Actions run.
  2. `adb install -r app-<abi>-debug.apk`.
  3. `npm run start` in `client/mobile` (its `prestart` hook runs
     `scripts/configure.js`, writing `src/lib/config.ts` + `activeTransport.ts`
     into the Metro bundle so local settings win).
  4. Point the device at Metro: `adb reverse tcp:8081 tcp:8081` (USB, most
     reliable), or shake → Settings → *Debug server host & port* → `<LAN-IP>:8081`.
  5. Edit any `src/**/*.ts|tsx` → Fast Refresh; reload via the dev menu.

  Cleartext to Metro is enabled only for debug builds by
  `android/app/src/debug/res/xml/network_security_config.xml`; `src/main` keeps
  the deny-all/pin config, so never copy the debug override into a release build.
  **Native staleness rule:** JS/TS/TSX edits are live forever over Metro, but a
  change to a Kotlin module, `AndroidManifest.xml`, gradle dependencies, or
  `src/native/specs/*` needs a new CI debug build + `adb install -r`.
- **Production (no Metro):** the `android` job builds `assembleRelease` +
  `bundleRelease` and uploads `aarvethu-student-release-apk` and
  `aarvethu-student-release-aab`. The JS bundle is embedded, the deny-all/pin
  network config applies, and R8/per-ABI splits are on.

The default transport is the process-memory UI sandbox in `src/data`. OTP is
`123456`, and mock payments/top-ups take 900ms and return `MOCK_TXN` IDs. No
money is collected. `scripts/configure.js` reads `AARVETHU_TRANSPORT` and
`AARVETHU_GATEWAY_URL` before Metro starts. Unknown fixture routes fail closed.
Do not point the app at the browser cookie API: it does not issue mobile bearer
tokens. Gateway mode needs a bearer-token OTP grant, an HTTPS gateway URL, and
real Android/iOS certificate pin sets. The configure script rejects gateway
mode until both native pin configurations are present.

## Native hardening

The RN 0.76 scaffold uses the New Architecture and Hermes defaults. Android
Keystore and iOS Keychain token stores are implemented. Android Play Integrity
is wired through a native module. Gateway mode fails closed if native
attestation is unavailable. Real certificate pins and the final mobile token
grant require the gateway host and identity contract. Placeholder pins are not
shipped. Android release enables R8/resource shrinking; a production signing
key must replace the scaffold debug signing before distribution.

## Native capability bridge

UI is 100% React Native; native owns OS capabilities only (see
`../../docs/mobile-architecture.md` §5–§8). Codegen contracts live in
`src/native/specs/Native*.ts`; logic-free facades in `src/native/*.ts` degrade
to mock/no-op in the sandbox or when a module is not linked:

- `notifications` — permission + local posting (WS `notif:*` → local banner)
- `location` — GPS + OS reverse geocode, matched against `lib/india.ts`
- `permissions` — logical permission checks + open app settings
- `network` — reachability (replaces netinfo; gateway/WS fail fast offline)
- `device` — app version/build + root/jailbreak signal
- `googleAuth` — native Google sign-in (Credential Manager / Google Sign-In SDK)

`scripts/configure.js` writes `mobileConfig.capabilities` (all on by default).
Drop one with `AARVETHU_DISABLE_CAPABILITIES=location,network`. No new npm
runtime dependency is added; Android is Kotlin on OS APIs, iOS is Swift on
`CLLocationManager`/`UNUserNotificationCenter`/`NWPathMonitor`.

The App Attest entitlement needs the DeviceCheck capability enabled for the App
ID (external prerequisite). Push delivery is deferred.

## Android signing key & Google OAuth fingerprints

The Android application ID / namespace is **`com.aarvethu.student`**. Google
Sign-in (Credential Manager) and Firebase Phone Auth both require that exact
package name plus the SHA-1 (Play Integrity also uses SHA-256) of the signing
certificate, registered in the GCP OAuth client and the Firebase Android app.

Fingerprints are read from a keystore with:

```sh
keytool -list -v -keystore <keystore> -alias <alias> -storepass <storepass> \
  | grep -E 'SHA1:|SHA256:'
```

Two certificates matter:

- **Debug** — the scaffold key (alias `androiddebugkey`, password `android`).
  It is **no longer tracked in git**: keep a copy at
  `android/app/debug.keystore` locally, and store its base64 in the
  `AARVETHU_DEBUG_KEYSTORE_BASE64` repository Secret so CI decodes it before
  building. Register its SHA-1 so debug builds sign in.
- **Release** — a real key that must never be committed. Generate it locally
  (it is gitignored) and keep the passwords in CI secrets:

  ```sh
  cd client/mobile/android/app
  keytool -genkeypair -v -keystore release.keystore -alias aarvethu \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$AARVETHU_RELEASE_STORE_PASSWORD" \
    -keypass "$AARVETHU_RELEASE_STORE_PASSWORD" \
    -dname "CN=AARVETHU, OU=Mobile, O=AARVETHU, L=Coimbatore, ST=Tamil Nadu, C=IN"
  ```

  The generated `release.keystore` is ignored by
  `client/mobile/.gitignore` (`*.keystore`, `*.jks`, `keystore.properties`);
  every keystore is ignored now that the debug key is injected by CI.
  Back the file and its passwords up somewhere safe: losing them permanently
  blocks Play Store updates for this package.

Release builds sign with it through the existing env contract — without these
vars Gradle falls back to the scaffold debug key (fine for local/CI assembles,
never for distribution):

```sh
export AARVETHU_RELEASE_STORE_FILE=release.keystore   # resolved from android/app
export AARVETHU_RELEASE_STORE_PASSWORD='<store password>'
export AARVETHU_RELEASE_KEY_ALIAS=aarvethu
export AARVETHU_RELEASE_KEY_PASSWORD='<key password>'
cd android && ./gradlew assembleRelease
```

Register the package + both fingerprints in **GCP Console → APIs & Services →
Credentials → the Android OAuth client** and in **Firebase → Project settings →
Your apps → Android app**. A key generated for a different package or not
registered here fails Google sign-in at runtime with a developer-error screen.
