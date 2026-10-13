// google-student-auth.tsx — the Student tab's Google (GIS) sign-in surface
// (user-directed, 2026-10-12).
//
// Replaces the former Clerk widget. Google Identity Services (GIS) owns the
// student credential: the OFFICIAL Google button (branding-compliant — never a
// custom fake "G") returns a signed ID-token JWT via the JS callback. This
// component hands that token to auth-context `loginWithGoogle()` →
// POST /api/auth/google/mint, where Vercel verifies the token (Google JWKS +
// aud/iss/exp/email_verified/nonce) before Go mints the AARVETHU session. The Go
// API remains the single session authority.
//
// FedCM-ready: `use_fedcm_for_button: true`, `auto_select: false`,
// `cancel_on_tap_outside: true`, and no deprecated display-moment listeners.
// (`use_fedcm_for_prompt` is deprecated upstream and intentionally omitted.)
//
// Google is OPTIONAL by construction: when NEXT_PUBLIC_GOOGLE_CLIENT_ID is
// absent the component renders a friendly configuration notice so local dev /
// preview still builds and partner sign-in keeps working.
'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, type AuthUser } from '@/lib/auth-context';
import { T } from '@/lib/tokens';
import { roleHome, roleLabel } from '@/lib/roles';
import { useToast } from '@/lib/toast-context';
import { StudentInlineError } from '@/components/ui/student-feedback';

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const GSI_SRC = 'https://accounts.google.com/gsi/client';

type GsiCredentialResponse = { credential?: string; select_by?: string };

type GsiIdConfiguration = {
  client_id: string;
  callback: (response: GsiCredentialResponse) => void;
  auto_select?: boolean;
  cancel_on_tap_outside?: boolean;
  login_hint?: string;
  context?: 'signin' | 'signup' | 'use';
  ux_mode?: 'popup' | 'redirect';
  use_fedcm_for_button?: boolean;
  button_auto_select?: boolean;
  nonce?: string;
  // Escape hatch for the Chrome 143→145 FedCM migration. GIS's IdConfiguration
  // has NO `params` field today: the top-level `nonce` above is the documented
  // GIS contract, and GIS maps it into the FedCM `params.nonce` internally.
  // Do NOT populate this until Google documents `params` support — GIS would
  // silently ignore it and the server-side re-check would then 401. Kept only
  // so a future GIS changelog update has a typed, reviewed place to land.
  params?: { nonce?: string };
};

type GsiButtonConfiguration = {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black' | 'outline_dark';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number | string;
  locale?: string;
  click_listener?: () => void;
  state?: string;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: GsiIdConfiguration) => void;
          renderButton: (parent: HTMLElement, options: GsiButtonConfiguration) => void;
          prompt: (momentListener?: (notification: unknown) => void) => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

// The GIS script is injected once per page and shared across mounts.
let gsiPromise: Promise<void> | null = null;

function loadGsi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiPromise) return gsiPromise;

  gsiPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('gsi load failed')));
      return;
    }
    const script = document.createElement('script');
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('gsi load failed'));
    document.head.appendChild(script);
  });
  return gsiPromise;
}

// A per-mount random nonce is placed in the ID token and re-checked server-side
// to blunt token replay. Falls back to a Math.random string when the crypto API
// is unavailable (it always is in a secure context, including localhost).
function randomNonce(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

/** Whether the Google student surface is configured for this deployment. */
export function googleStudentEnabled(): boolean {
  return Boolean(clientId);
}

export function GoogleStudentAuth({
  email,
  rememberMe,
  triggerNonce,
  onDone,
}: {
  email: string;
  rememberMe: boolean;
  /** Parent bumps this to open the Google account chooser with the typed email. */
  triggerNonce: number;
  onDone: (user: AuthUser) => void;
}) {
  const { loginWithGoogle } = useAuth();
  const router = useRouter();
  const { notify } = useToast();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);
  const rememberRef = useRef(rememberMe);
  const emailRef = useRef(email);
  const onDoneRef = useRef(onDone);
  const startedRef = useRef(false);
  const nonceRef = useRef<string>('');

  rememberRef.current = rememberMe;
  emailRef.current = email;
  onDoneRef.current = onDone;
  if (!nonceRef.current) nonceRef.current = randomNonce();

  const handleCredential = useCallback(
    (response: GsiCredentialResponse) => {
      if (!response?.credential || startedRef.current) return;
      startedRef.current = true;
      setBusy(true);
      setError('');
      loginWithGoogle(response.credential, nonceRef.current, rememberRef.current)
        .then((user) => onDoneRef.current(user))
        .catch((e: unknown) => {
          const body = (e as { body?: { error?: string; code?: string; actualRole?: string } })?.body;
          // Post-credential cross-role outcome (2026-10-13): the Google email is
          // proven but belongs to another role. Name it and route to that portal.
          if (body?.code === 'ROLE_MISMATCH' && body.actualRole && roleHome[body.actualRole]) {
            notify(
              `This email is registered as ${roleLabel(body.actualRole)}. Redirecting to your account…`,
              'error',
            );
            router.replace(roleHome[body.actualRole]);
            return;
          }
          // A config error is not a credential error — say so plainly instead
          // of the generic retry copy (A3). Reuses StudentInlineError (Lumina).
          const incidentId = (e as { incidentId?: string })?.incidentId;
          if (body?.code === 'GOOGLE_CLIENT_ID_MISSING') {
            setError(
              'Student sign-in is being set up (missing configuration). Adding the Google client id on the host requires a redeploy before it takes effect — please try partner sign-in or come back after the next deploy.',
            );
          } else {
            const base = body?.error || 'Could not complete sign-in. Please try again.';
            // Surface the public incident reference (§3.11) so a user-quoted
            // failure joins to the exact request; never show raw 5xx detail.
            setError(
              incidentId && !base.includes(incidentId)
                ? `${base} Reference: ${incidentId}.`
                : base,
            );
          }
          setBusy(false);
          startedRef.current = false;
        });
    },
    [loginWithGoogle, router, notify],
  );

  // Inject GIS and render the official "Continue with Google" button once.
  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    loadGsi()
      .then(() => {
        if (cancelled || !buttonRef.current || !window.google?.accounts?.id) return;
        // Chrome 143–144 dual-support / 145 enforcement of the FedCM nonce
        // relocation happens INSIDE Google's gsi/client library. Top-level
        // nonce is the correct GIS IdConfiguration contract here — do not
        // "move it into params" (see the params note on the type above).
        // https://developer.chrome.com/blog/fedcm-chrome-143-updates
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleCredential,
          auto_select: false,
          cancel_on_tap_outside: true,
          use_fedcm_for_button: true,
          button_auto_select: false,
          nonce: nonceRef.current,
        });
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          logo_alignment: 'left',
          width: buttonRef.current.offsetWidth || 320,
        });
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load Google sign-in. Please try again.');
      });
    return () => {
      cancelled = true;
    };
  }, [handleCredential]);

  // The bottom "Continue with Google" button (rendered only for a valid typed
  // email) bumps triggerNonce: re-initialize with the email as login_hint, then
  // open the account chooser. Never calls /auth/email/check or any OTP route.
  useEffect(() => {
    if (!ready || !clientId || triggerNonce === 0) return;
    const gis = window.google?.accounts?.id;
    if (!gis) return;
    setError('');
    // Top-level nonce is the GIS contract (see the button effect above and the
    // Chrome 143→145 note on GsiIdConfiguration); the FedCM params migration
    // is owned by gsi/client.
    gis.initialize({
      client_id: clientId,
      callback: handleCredential,
      auto_select: false,
      cancel_on_tap_outside: true,
      use_fedcm_for_button: true,
      button_auto_select: false,
      login_hint: emailRef.current || undefined,
      nonce: nonceRef.current,
    });
    gis.prompt();
  }, [triggerNonce, ready, handleCredential]);

  if (!clientId) {
    return (
      <div
        className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        role="status"
      >
        Student sign-in is being set up. Please try again shortly, or use
        partner sign-in.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && <StudentInlineError className="text-center text-xs">{error}</StudentInlineError>}
      {/* The official GIS button is ALWAYS mounted (never replaced by a busy/
          error state) so a ROLE_MISMATCH toast/redirect is purely additive and
          never unmounts "Continue with Google". Busy only dims and locks it. */}
      <div
        ref={buttonRef}
        aria-busy={busy}
        className={`flex justify-center min-h-[44px] transition-opacity ${
          busy ? 'opacity-60 pointer-events-none' : ''
        }`}
      />
      {busy && (
        <p className="text-center text-sm" style={{ color: T.muted }}>
          Signing you in…
        </p>
      )}
    </div>
  );
}