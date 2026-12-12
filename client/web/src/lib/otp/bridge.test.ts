// bridge.test.ts — the deployment-readiness rules (user-directed 2026-12-08).
// Run with: node --test src/lib/otp/bridge.test.ts   (Node ≥ 22 strips TS types)
//
// Covers the two ways a login 5xx used to become an unnameable "Something went
// wrong on our side": a bridge transport failure flattened into one 502, and a
// deployment whose configuration could not be read back at all.
//
// Only dependency-free modules are imported (bridge-errors.ts, config.ts):
// node --test resolves ESM without the bundler's extension handling, so the
// rest of lib/otp (which uses extensionless imports) is not importable here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyBridgeError } from './bridge-errors.ts';
import { bridgeBases } from './config.ts';

// fetchCause builds the shape undici throws: a TypeError whose `cause` carries
// the socket/DNS/TLS code.
function fetchCause(detail: { code?: string; message?: string }): TypeError {
  return Object.assign(new TypeError('fetch failed'), { cause: detail });
}

test('a bridge transport failure is classified, not flattened', () => {
  assert.equal(classifyBridgeError(new Error('anything'), true), 'BRIDGE_TIMEOUT');
  assert.equal(classifyBridgeError(fetchCause({ code: 'ENOTFOUND' }), false), 'BRIDGE_UNREACHABLE');
  assert.equal(classifyBridgeError(fetchCause({ code: 'ECONNREFUSED' }), false), 'BRIDGE_UNREACHABLE');
  assert.equal(classifyBridgeError(fetchCause({ code: 'EAI_AGAIN' }), false), 'BRIDGE_UNREACHABLE');
  assert.equal(
    classifyBridgeError(fetchCause({ message: 'unable to verify the first certificate' }), false),
    'BRIDGE_TLS',
  );
  assert.equal(classifyBridgeError(new Error('self-signed certificate in chain'), false), 'BRIDGE_TLS');
  // An unrecognised failure still names the hop rather than reporting nothing.
  assert.equal(classifyBridgeError(undefined, false), 'BRIDGE_UNREACHABLE');
});

test('bridge bases keep the internal URL first and fall back to the public base', () => {
  const saved = {
    internal: process.env.API_INTERNAL_URL,
    public: process.env.NEXT_PUBLIC_API_URL,
  };
  const restore = () => {
    if (saved.internal === undefined) delete process.env.API_INTERNAL_URL;
    else process.env.API_INTERNAL_URL = saved.internal;
    if (saved.public === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = saved.public;
  };
  try {
    process.env.API_INTERNAL_URL = 'https://internal.example/api/';
    process.env.NEXT_PUBLIC_API_URL = 'https://public.example/api';
    assert.deepEqual(bridgeBases(), ['https://internal.example/api', 'https://public.example/api']);

    // A Render-internal hostname alone must not be the only base: the public
    // base is what the /api/:path* rewrite already proves works.
    delete process.env.API_INTERNAL_URL;
    assert.deepEqual(bridgeBases(), ['https://public.example/api']);

    delete process.env.NEXT_PUBLIC_API_URL;
    assert.deepEqual(bridgeBases(), ['http://localhost:8080/api']);
  } finally {
    restore();
  }
});
