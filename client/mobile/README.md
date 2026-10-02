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
node scripts/bundle-budget.js   # report the Release JS bundle (baseline 2159 KB)
npm run android
# or: npm run ios
```

Set `MOBILE_BUNDLE_BUDGET_KB` to make the bundle step fail on a regression.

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

`scripts/configure.js` writes `mobileConfig.capabilities` (all on by default).
Drop one with `AARVETHU_DISABLE_CAPABILITIES=location,network`. No new npm
runtime dependency is added; Android is Kotlin on OS APIs, iOS is Swift on
`CLLocationManager`/`UNUserNotificationCenter`/`NWPathMonitor`.

Release signing reads `AARVETHU_RELEASE_STORE_FILE`,
`AARVETHU_RELEASE_STORE_PASSWORD`, `AARVETHU_RELEASE_KEY_ALIAS` and
`AARVETHU_RELEASE_KEY_PASSWORD`; without them the scaffold debug key is used.
The App Attest entitlement needs the DeviceCheck capability enabled for the App
ID (external prerequisite). Push delivery is deferred.
