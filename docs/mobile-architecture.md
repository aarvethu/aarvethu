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

Run `npm run typecheck`, `npm run lint`, and `npm test -- --runInBand` in
`client/mobile`. Android release can be checked with
`cd android && ./gradlew assembleRelease` where the SDK is installed. An iOS
archive requires Xcode on macOS. Production cutover requires a reviewed mobile
bearer-token grant, gateway origin, active plus backup SPKI pins for both
platforms, gateway validation of Play Integrity/App Attest evidence, and
production signing credentials.
