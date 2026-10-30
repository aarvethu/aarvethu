# AARVETHU mobile architecture

## 1. Scope and traceability

`client/mobile` is the student-only React Native client. It mirrors the student
web sources in `client/web/src/features/student`, its catalog and admission
hooks, and the route registrations in `server/internal/router/router.go`.
Screens use the shared Lumina-equivalent primitives in
`client/mobile/src/components/ui/Lumina.tsx`; navigation mirrors
`STUDENT_BOTTOM_TABS` and `STUDENT_SHELL` in `client/web/src/components/nav-config.ts`.

## 2. User-directed mobile mock exception (2026-09-23)

The mobile fixture transport is permitted solely as a temporary, deletable UI
sandbox while a mobile bearer-token grant and gateway credentials are not
available. It mutates only process-memory fixtures and uses the documented
900ms `MOCK_TXN` behavior. It never replaces the server's DB, Valkey, R2,
DB-backed guide reviews, or server-side trust enforcement. Fixture review rows
exist only to exercise the isolated mobile UI. Gateway cutover removes
`src/data` and `src/lib/transports/mockTransport.ts` without changing screen or
hook call sites. `scripts/configure.js` generates the active transport import,
and every request passes through `src/lib/request.ts`.

## 3. Authentication cutover constraint

The browser API currently returns cookie sessions from OTP verification. Mobile
must not attempt to scrape or store browser cookies. Before selecting the
gateway transport, the gateway or identity service must provide a mobile
bearer-token response for the existing OTP flow. Native Keychain/Keystore and
attestation modules are then the token/integrity owners. The compile-time
configuration script rejects gateway mode until both platforms have real
certificate pins. The existing Go cookie API cannot satisfy that contract,
and direct mobile validation against it is not possible.

## 4. Implementation map and checks

The five primary tabs and nine drawer destinations trace to `nav-config.ts`.
`src/features/student` contains Dashboard, Search, College Profile, Compare,
Applications, Apply Wizard, Cutoff Predictor, Saved Colleges, Student Guide,
Profile, Guidelines, Notifications, and Chats. Their data hooks all call the
single request seam. The mock route table follows the registered Go routes;
unknown routes return 404 so missing wiring is visible.

**Functional parity with the web student portal is the contract.** The frozen
matrix in `../docs/mobile-parity.md` (doc: `client/web/src/components/nav-config.ts`,
`client/mobile/src/app/{linking.ts,RootNavigator.tsx}`) records which surfaces
MATCH, which are INTENTIONAL divergences (Google web-only login, native Maps
autofill, local notifications, RN `Share` in place of the web PDF), and the
remaining drift ledger. Anyone changing either client must re-check the relevant
row and not flip a decision without user direction. Key aligned surfaces since
2026-10-20i: 086 course taxonomy (degree+branch cascade, retired
`STREAM_DEGREE_COURSE`), facet-counted search filters, management-OTP constants
(`lib/admissions-constants.ts`), the broadcast-lead guide flow (100-credit
escrow, no top-up), the 428 native gate broadcast, and the 15-min pending-auth
deep-link redirect.

Run `npm run typecheck`, `npm run lint`, and `npm test -- --runInBand` in
`client/mobile`. Report the Release JS bundle with
`node scripts/bundle-budget.js` (baseline 2332 KB; set
`MOBILE_BUNDLE_BUDGET_KB` to enforce). Android **APK and AAB artifacts are built
and released only by GitHub Actions** (`.github/workflows/mobile-ci.yml`,
`assembleRelease` + `bundleRelease`); local `gradlew` builds are prohibited
(user-directed 2026-10-30, see §7.1). An iOS
archive requires Xcode on macOS. Production cutover requires a reviewed mobile
bearer-token grant, gateway origin, active plus backup SPKI pins for both
platforms, gateway validation of Play Integrity/App Attest evidence, and
production signing credentials.

## 5. Thin native capability bridge (user-directed, 2026-10-02)

The UI stays 100% React Native. Native code exists only for OS capabilities,
lazily loaded, and is reached through logic-free facades. The dominant binary
cost is the RN/Hermes runtime and no capability work changes that; "lighter"
here means **no new npm runtime dependency** — every capability is either in RN
core or a hand-written in-repo module.

```
JS / RN (UI, nav, TanStack Query, theming)
  lib/request.ts · lib/realtime.ts · lib/auth.tsx      ← single seams
        │ typed facades: src/native/*.ts                ← no logic, just calls
Native TurboModule layer (New Arch, lazily loaded)
  Kotlin (Android) + Swift (iOS)
  secure-store · integrity · notifications · location · permissions · network · device
        │ HTTPS (pinned) + bearer
Go server — owns ALL truth, trust rules §12, single mutation path §3.5
```

**Ownership law (non-negotiable).**
1. Native never holds business logic — it reads/writes OS state and returns
   primitives. It never decides eligibility, pricing, credits, or trust.
2. JS never touches secrets or OS APIs directly — no AsyncStorage for tokens,
   no third-party geocoder, no community permissions/netinfo/geolocation.
3. The server remains the single source of truth; native capabilities are
   inputs to it, never verdicts.

**Capability ownership.**

| Capability | Where | Contract |
|---|---|---|
| UI, nav, data binding | JS/RN | portable, Lumina parity |
| Token storage | Native | Keychain/Keystore (`NativeSecureStore`) |
| Device attestation | Native | Play Integrity / App Attest (`NativeIntegrity`) |
| Location + reverse geocode | Native | `NativeLocation` (OS geocoder, not Nominatim) |
| Notification permission/channel | Native | `NativeNotifications` |
| Generic permissions + app settings | Native | `NativePermissions` |
| Connectivity/reachability | Native | `NativeNetwork` (replaces netinfo) |
| App metadata + root/jailbreak | Native | `NativeDevice` |
| Open in Google Maps | JS | `Linking.openURL` (RN core) |
| Notification list | JS → server | `engagement` domain |
| Push delivery (FCM/APNs) | Server | deferred (W5b), needs a server sender |

**Facades and the mock sandbox.** `src/native/specs/Native*.ts` are the codegen
contracts (primitive-only; complex values cross as JSON strings).
`src/native/{notifications,location,permissions,network,device}.ts` are the
facades. `src/native/capability.ts` resolves a module only when the generated
`mobileConfig.capabilities` flag is on and the module is linked; otherwise the
facade returns a documented mock/no-op. `detectLocation()` returns the
Coimbatore fixture in mock mode, notifications read `granted` and post nothing,
network fails open to reachable, and device info returns `0.1.0/1/false`.
`scripts/configure.js` writes the flag matrix (all on by default; disable with
`AARVETHU_DISABLE_CAPABILITIES=location,network`), so a capability can be dropped
from a build without touching screen code. The `src/data` prototype and
`mockTransport.ts` remain untouched and deletable.

**Wiring.** WS `notif:*` events (a dirty hint, `{"reason":"changed"}`) now also
raise a best-effort local notification; the WS reconnect and the gateway
transport fail fast when offline; `ProfileScreen` offers a native "Detect my
location" autofill for state/district/city; `CollegeProfileScreen` opens the
campus in Maps.

## 6. Native module inventory (2026-10-02)

- Android: `AarvethuSecurityPackage` (SecureStore, DeviceIntegrity) and
  `AarvethuCapabilitiesPackage` (Notifications, Location, Permissions, Network,
  Device), registered in `MainApplication.kt`. Location/notifications/network
  are built on OS APIs only; permissions use the React `PermissionAwareActivity`
  listener. Manifest declares `ACCESS_NETWORK_STATE`, coarse/fine location and
  `POST_NOTIFICATIONS`. `androidx.core` provides `ContextCompat` /
  `NotificationCompat`.
- iOS: the two security modules are migrated to Swift and the five capability
  modules are Swift. `AarvethuNativeModules.m` is the single
  `RCT_EXTERN_MODULE` shim; `AarvethuMobile-Bridging-Header.h` exposes the React
  promise types. `AarvethuMobile.entitlements` carries the App Attest
  environment (DeviceCheck capability is an external prerequisite; push
  `aps-environment` is deferred with W5b).

## 7. Security and release posture

Certificate pinning remains the gateway prerequisite: `configure.js` still
refuses gateway mode until `network_security_config.xml` has a `<pin-set>` and
`Info.plist` has `NSPinnedDomains`. Release signing reads a real keystore from
`AARVETHU_RELEASE_{STORE_FILE,STORE_PASSWORD,KEY_ALIAS,KEY_PASSWORD}` and falls
back to the scaffold debug key when unset (so local/CI assembles still run).
Release builds use R8/resource shrinking and per-ABI APKs (`universalApk false`)
to keep the download small. A biometric gate before token access is not
included.

The Android application ID / namespace is **`com.aarvethu.student`**
(`android/app/build.gradle`, the Kotlin sources under
`android/app/src/main/java/com/aarvethu/student/`, and the codegen
`javaPackageName` in `package.json`). Google Sign-in and Firebase Phone Auth
register that exact package with the SHA-1/SHA-256 of each signing certificate
(debug + release) in GCP OAuth / Firebase Console; `client/mobile/README.md`
"Android signing key & Google OAuth fingerprints" is the generation + read
runbook. Every keystore is gitignored (`*.keystore`, `*.jks`,
`keystore.properties`) and never committed; CI decodes the debug key from the
`AARVETHU_DEBUG_KEYSTORE_BASE64` repository Secret before building, so the
signed fingerprint stays stable and matches GCP. The per-environment Firebase
Android descriptor `android/app/google-services.json` (and iOS
`GoogleService-Info.plist`) is likewise gitignored and injected by CI; runtime
Firebase config still loads from `.env` via `configure.js`.

### 7.1 Development APK (Metro) vs production APK (2026-10-02)

An APK request is ambiguous until the intent is stated, so the build intent is
always confirmed first.

**Development (`assembleDebug`) — Metro required.** A debug APK ships the native
shell (Kotlin, codegen modules, Hermes runtime) but **no JS bundle**; it asks
Metro for the JS at launch. The APK does not care where Metro runs, only that it
can reach the address it is given.

1. Install the CI artifact (`adb install -r app-debug.apk`).
2. Run `npm run start` in `client/mobile`; the `prestart` hook runs
   `scripts/configure.js`, which writes `src/lib/config.ts` +
   `activeTransport.ts` into the Metro bundle, so local settings win.
3. Point the phone at Metro: `adb reverse tcp:8081 tcp:8081` (USB, most
   reliable), or shake → Settings → *Debug server host & port* → `<LAN-IP>:8081`.
4. Edit & save → Fast Refresh; reload via the dev menu.

It stays a debug build (`getUseDeveloperSupport() = BuildConfig.DEBUG`) and
allows cleartext to Metro through the debug-only source set override
`android/app/src/debug/res/xml/network_security_config.xml`
(`cleartextTrafficPermitted="true"`). The debug source set wins for debug builds,
so `src/main`'s deny-all/pin configuration is untouched. A `networkSecurityConfig`
resource takes precedence over `android:usesCleartextTraffic`, which is why the
debug resource is required for Metro to load.

**Native staleness rule.** JS/TS/TSX changes are live forever over Metro.
Changes to Kotlin modules, `AndroidManifest.xml`, gradle dependencies, or the
codegen specs in `src/native/specs/` change the installed APK's contract: a new
CI build + `adb install -r` is required before they take effect.

**Production (`assembleRelease`) — no Metro.** A release build ignores Metro,
embeds the JS bundle produced by `configure.js`, keeps the `src/main`
deny-all/pin network config (the debug cleartext override is never applied), and
uses R8/resource shrinking and per-ABI splits.

`mobile-ci.yml` runs `static` (typecheck/lint/tests/bundle budget), `android`
(`assembleRelease` → artifact `aarvethu-student-release-apk`, `bundleRelease` →
artifact `aarvethu-student-release-aab`), and `android-debug` (`assembleDebug` →
artifact `aarvethu-student-debug-apk`). It triggers on push/PR under
`client/mobile/**` and on manual `workflow_dispatch`; there is **no** iOS job.
**CI is the only build path** — a local `./gradlew` build is prohibited
(user-directed 2026-10-30). The `android-debug` job was re-added 2026-10-30 to
restore the Metro-based development flow in this section; the retired
`workflow_dispatch` `android` input (debug/release/both) is **not** restored, so a
run always produces both the release and debug APKs.

## 8. Explicit tradeoff

Do not pursue this bridge model if the app must be under a hard size budget
(~15 MB), is graphics/AR/offline-large-dataset heavy, or will be staffed as
separate Android and iOS teams — switch to KMP or pure native instead. A thin
form-and-list student client over the Go API is none of these.
