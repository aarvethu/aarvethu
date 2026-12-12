# client/mobile — sub-tree rules (AARVETHU app)

The root `AGENTS.md` owns the mandate, the native boundary (§3.12), the APK
build-intent gate (§3.13) and the CI/CD gate (§7). A more specific rule here
wins over the root file; everything below is a consequence of those sections and
must not contradict them.

## Runner

- **No shell on a phone/web chat.** The gate is `Verify`'s `mobile` job
  (typecheck → eslint → jest → release JS bundle budget), so push the branch and
  read the run; never claim a local pass. In a terminal harness the same gate is
  `make verify-mobile` from the repo root.
- **Native builds are CI-only.** `./gradlew` locally is prohibited (§3.13):
  `mobile-ci.yml` owns the release APK + AAB (`android`) and the debug APK
  (`android-debug`), and both need the `AARVETHU_DEBUG_KEYSTORE_BASE64` secret.
  A native change (Kotlin module, manifest, gradle dependency, `src/native/specs/`)
  is proven by that build, not by a JS-only run.

## Generated files — never edit

- `src/lib/config.ts` and `src/lib/activeTransport.ts` are written by
  `scripts/configure.js` from the env (via each `pre*` npm script). Change the
  script or the workflow `env:`, never the generated file.
- `scripts/configure.js` refuses gateway mode without HTTPS
  `AARVETHU_GATEWAY_URL`/`AARVETHU_WEB_URL` **and** real pins in the Android
  `network_security_config.xml` and the iOS `Info.plist`; never weaken that gate
  to make a build pass.

## Code rules

- UI is 100% React Native; native code owns OS capabilities only (§3.12). Facades
  in `src/native/*.ts` stay logic-free, contracts in `src/native/specs/` carry
  primitives (JSON strings for complex values), and `src/native/capability.ts`
  returns the documented mock when a module is not linked.
- One in-repo module per capability; **no new npm runtime dependency** without an
  explicit request. The `src/data` + `src/lib/transports/mockTransport.ts`
  prototype stays untouched and deletable.
- The server remains the single source of truth: a capability is an input, never a
  verdict, and `src/lib/*` never reads a secret or an OS API directly.
