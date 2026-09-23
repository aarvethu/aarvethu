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
npm run android
# or: npm run ios
```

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
