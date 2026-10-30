const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

// Minimal dependency-free .env loader for local native builds. Values already
// present in the shell win, so CI can override without editing the file.
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = raw.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

// Pure validation, exported so tests can assert the gateway refusal rules
// (Phase 2 mobile-parity) without writing the generated config files.
function validateGateway({mode, url, webUrl, androidXml, iosPlist}) {
  if (!['mock', 'gateway'].includes(mode)) return 'AARVETHU_TRANSPORT must be mock or gateway';
  if (mode !== 'gateway') return null;
  if (!/^https:\/\/[^/]+$/.test(url)) return 'Gateway mode needs an HTTPS AARVETHU_GATEWAY_URL';
  if (!/^https:\/\/[^/]+$/.test(webUrl)) return 'Gateway mode needs an HTTPS AARVETHU_WEB_URL';
  if (!androidXml.includes('<pin-set') || !iosPlist.includes('<key>NSPinnedDomains</key>')) {
    return 'Configure real Android and iOS certificate pins before enabling gateway mode';
  }
  return null;
}

// Safe to import from tests: the write path runs only when executed directly.
if (require.main === module) {
  loadEnvFile(path.join(root, '.env'));
  const mode = process.env.AARVETHU_TRANSPORT || 'mock';
  // The web (Vercel) origin hosts the email-OTP route handlers. Mobile calls it
  // directly for /auth/email/otp/* because the OTP lifecycle lives in the web
  // client, not the Go gateway.
  const url = process.env.AARVETHU_GATEWAY_URL || '';
  const webUrl = process.env.AARVETHU_WEB_URL || '';
  const androidXml = fs.readFileSync(path.join(root, 'android/app/src/main/res/xml/network_security_config.xml'), 'utf8');
  const iosPlist = fs.readFileSync(path.join(root, 'ios/AarvethuMobile/Info.plist'), 'utf8');
  const refusal = validateGateway({mode, url, webUrl, androidXml, iosPlist});
  if (refusal) throw new Error(refusal);
  // Capability flags are compile-time switches, never secrets. Native facades read
  // them so a capability can be removed from a build without touching screen code.
  const CAPABILITIES = ['notifications', 'location', 'permissions', 'network', 'device', 'googleAuth', 'documentPicker'];
  const disabled = (process.env.AARVETHU_DISABLE_CAPABILITIES || '').split(',').map(value => value.trim()).filter(Boolean);
  for (const name of disabled) {
    if (!CAPABILITIES.includes(name)) throw new Error(`Unknown capability in AARVETHU_DISABLE_CAPABILITIES: ${name}`);
  }
  const capabilityFlags = Object.fromEntries(CAPABILITIES.map(name => [name, !disabled.includes(name)]));
  // Firebase Phone Auth replaces the mocked student mobile gate. These are the
  // public Web-app settings (never the service-account key); the Go server only
  // needs FIREBASE_PROJECT_ID to verify the ID token.
  const projectId = process.env.FIREBASE_PROJECT_ID || '';
  const firebase = {
    apiKey: process.env.FIREBASE_API_KEY || '',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
    projectId,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '',
    appId: process.env.FIREBASE_APP_ID || '',
    // @react-native-firebase/app requires a non-empty databaseURL even when the
    // Realtime Database is unused; derive the conventional URL when omitted.
    databaseURL: process.env.FIREBASE_DATABASE_URL || (projectId ? `https://${projectId}-default-rtdb.firebaseio.com` : ''),
  };
  // Google sign-in client ids for the native Android / iOS flows. Enabled by
  // the compile-time googleAuth capability flag; disabled by default so local
  // dev and mock transport keep working without GCP Console credentials.
  const googleAuth = {
    enabled: (process.env.AARVETHU_GOOGLE_AUTH_ENABLED || 'false') === 'true',
    // The server (web) client id is the ID-token audience the Vercel mint
    // route verifies; the Android/iOS ids identify the native OAuth clients.
    serverClientId: process.env.AARVETHU_GOOGLE_SERVER_CLIENT_ID || '',
    androidClientId: process.env.AARVETHU_GOOGLE_ANDROID_CLIENT_ID || '',
    iosClientId: process.env.AARVETHU_GOOGLE_IOS_CLIENT_ID || '',
  };
  // Dev-mock student mobile OTP (user-directed 2026-10-29). Mirrors the server
  // OTP_MOCK_ENABLED / OTP_DEV_CODE so the gateway verify path can be exercised
  // without a real SMS. Compile-time switch, never a secret; disabled by
  // setting AARVETHU_OTP_MOCK_ENABLED=false to force the Firebase path.
  const otpMock = {
    enabled: (process.env.AARVETHU_OTP_MOCK_ENABLED || 'true') === 'true',
    devCode: process.env.AARVETHU_OTP_DEV_CODE || '123456',
  };
  const contents = `/** Generated by scripts/configure.js before bundling. Never place secrets here. */\nexport type CapabilityName = 'notifications' | 'location' | 'permissions' | 'network' | 'device' | 'googleAuth' | 'documentPicker';\nexport type FirebaseConfig = {apiKey: string; authDomain: string; projectId: string; storageBucket: string; messagingSenderId: string; appId: string; databaseURL: string};\nexport type GoogleAuthConfig = {enabled: boolean; serverClientId: string; androidClientId: string; iosClientId: string};\nexport type OtpMockConfig = {enabled: boolean; devCode: string};\nexport const mobileConfig: {transport: 'mock' | 'gateway'; gatewayUrl: string; otpUrl: string; capabilities: Record<CapabilityName, boolean>; firebase: FirebaseConfig; googleAuth: GoogleAuthConfig; otpMock: OtpMockConfig} = {transport: ${JSON.stringify(mode)}, gatewayUrl: ${JSON.stringify(url)}, otpUrl: ${JSON.stringify(webUrl)}, capabilities: ${JSON.stringify(capabilityFlags)}, firebase: ${JSON.stringify(firebase)}, googleAuth: ${JSON.stringify(googleAuth)}, otpMock: ${JSON.stringify(otpMock)}};\n`;
  fs.writeFileSync(path.join(root, 'src/lib/config.ts'), contents);
  const selected = mode === 'gateway' ? 'gatewayTransport' : 'mockWithRefresh';
  const modulePath = mode === 'gateway' ? './transports/gatewayTransport' : './transports/mockTransport';
  fs.writeFileSync(path.join(root, 'src/lib/activeTransport.ts'), `/** Generated by scripts/configure.js. */\nimport {${selected}} from '${modulePath}';\nexport const activeTransport = ${selected};\n`);
}

exports.validateGateway = validateGateway;