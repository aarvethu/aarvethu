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
node scripts/bundle-budget.js   # report the Release JS bundle (baseline 2319 KB)
npm run android
# or: npm run ios
```

Set `MOBILE_BUNDLE_BUDGET_KB` to make the bundle step fail on a regression.

Firebase Phone Auth reads `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`,
`FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`
and `FIREBASE_APP_ID` from `client/mobile/.env` (gitignored) or the shell. These
are public Web-app identifiers, never secrets. CI reads the same names from
repository Variables. Register an Android app (`com.aarvethumobile`) and the iOS
bundle in Firebase Console, enable Authentication → Phone, and add the Android
SHA-1/SHA-256 fingerprints before testing on a device.

Google sign-in reads `AARVETHU_GOOGLE_AUTH_ENABLED`,
`AARVETHU_GOOGLE_SERVER_CLIENT_ID` (the web OAuth client, i.e. the ID-token
audience), `AARVETHU_GOOGLE_ANDROID_CLIENT_ID` and
`AARVETHU_GOOGLE_IOS_CLIENT_ID` from the same `.env`/shell and writes
`mobileConfig.googleAuth`. The app posts the native ID token to the web client's
`/api/auth/google/mint` bridge, so the Vercel `NEXT_PUBLIC_GOOGLE_CLIENT_IDS`
list must include the Android and iOS client IDs too. Mock transport ignores the client IDs and returns a deterministic credential.
On iOS, register the reversed iOS client ID as a URL scheme in `Info.plist` (and
`GIDClientID` for the fallback) so `GIDSignIn` can complete its redirect; Android
Credential Manager needs no manifest entry beyond the Play Services auth artifact.

## Build an APK

State the intent first — development and production APKs are mutually exclusive
(see `../../docs/mobile-architecture.md` §7.1).

- **Development (Metro):** `cd android && ./gradlew assembleDebug`. The APK ships
  no JS bundle and asks Metro for it at launch. Start `npm run start`, then
  `adb reverse tcp:8081 tcp:8081` (USB) or set the debug server host to
  `<LAN-IP>:8081`. Cleartext to Metro is enabled only for debug builds by
  `android/app/src/debug/res/xml/network_security_config.xml`; `src/main` keeps
  the deny-all/pin config. JS edits ride Fast Refresh; native changes require a
  new CI build + reinstall. CI: the `android-debug` job uploads
  `aarvethu-student-debug-apk`.
- **Production (no Metro):** `cd android && ./gradlew assembleRelease`. The JS
  bundle is embedded, the deny-all/pin network config applies, and R8/per-ABI
  splits are on. CI: the `android` job uploads `aarvethu-student-release-apk`.
  `mobile-ci.yml` `workflow_dispatch` takes an `android` input
  (`both`/`debug`/`release`).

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

Release signing reads `AARVETHU_RELEASE_STORE_FILE`,
`AARVETHU_RELEASE_STORE_PASSWORD`, `AARVETHU_RELEASE_KEY_ALIAS` and
`AARVETHU_RELEASE_KEY_PASSWORD`; without them the scaffold debug key is used.
The App Attest entitlement needs the DeviceCheck capability enabled for the App
ID (external prerequisite). Push delivery is deferred.
