 // login page — AARVETHU password-only login (user-directed migration of the
 // LoginModal to a dedicated route). See doc/client-architecture.md §6.1.
 // Left: email + password + remember-me form → real POST /auth/login.
 // Right: brand image panel (login_image.webp), hidden on mobile. Post-login
 // redirection uses the internal pending-redirect store (auth-redirect.ts) —
 // never a URL parameter.
 'use client';
 import { useState, useEffect } from 'react';
 import { useRouter } from 'next/navigation';
 import Image from 'next/image';
 import { T, C } from '@/lib/tokens';
 import { Btn, Field, TInput } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { useAuth } from '@/lib/auth-context';
 import { RegisterModal } from '@/components/auth-modals';
 import { consumePendingRedirect } from '@/lib/auth-redirect';
 import logoUrl from '@/assets/logo.webp';
 import loginImageUrl from '@/assets/login_image.webp';
 
 const roleHome: Record<string, string> = {
   student: '/dashboard',
   college: '/college/dashboard',
   admin: '/admin/dashboard',
   support: '/support/dashboard',
 };
 
 export default function LoginPage() {
   const router = useRouter();
   const { user, loading, login } = useAuth();
   const [email, setEmail] = useState('');
   const [password, setPassword] = useState('');
   const [rememberMe, setRememberMe] = useState(false);
   const [error, setError] = useState('');
   const [busy, setBusy] = useState(false);
    const [registerOpen, setRegisterOpen] = useState(false);

   // Already authenticated → bounce to the role home (fresh entry).
   useEffect(() => {
     if (!loading && user) {
       router.replace(roleHome[user.role] || '/');
     }
   }, [loading, user, router]);
 
   if (!loading && user) return null;
 
   const submit = async () => {
     setError('');
     setBusy(true);
     try {
       const authed = await login(email, password, rememberMe);
       const fallback = roleHome[authed.role] || '/';
       router.replace(consumePendingRedirect(fallback));
     } catch (e) {
       setError((e as { body?: { error?: string } })?.body?.error || 'Login failed');
       setBusy(false);
     }
   };
 
    return (
      <div className="min-h-screen flex relative">
        {/* Top-left: logo */}
        <div className="absolute top-5 left-5 z-10">
          <Image
            src={logoUrl}
            alt="AARVETHU"
            width={158}
            height={36}
            className="h-9 w-auto object-contain"
          />
        </div>

        {/* Left: form */}
        <div className="flex-1 flex items-center justify-center px-4 py-12" style={{ background: T.bg }}>
          <div className="w-full max-w-sm">
            {/* Back button */}
            <button
              onClick={() => router.back()}
              aria-label="Go back"
              className="flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium mb-8"
              style={{ color: T.ink, borderColor: C.border, background: T.surface }}
            >
              <I.ArrowL size={16} />
              Back
            </button>

            <h1 className="text-2xl font-bold text-center" style={{ color: T.ink }}>
             Welcome back
           </h1>
           <p className="text-sm text-center mt-1 mb-8" style={{ color: C.body }}>
             Log in to continue to your dashboard.
           </p>
 
            {error && (
              <p className="text-xs mb-3 text-center" style={{ color: C.danger }}>
                {error}
              </p>
            )}

            {/* Demo/sandbox credentials — tap a role to autofill (reference parity) */}
            <div className="mb-5">
              <p className="text-xs mb-2 text-center" style={{ color: C.muted }}>
                Demo/sandbox build — tap a role to autofill its demo credentials.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Student', email: 'student@demo.aarvethu.com', password: 'Demo@123' },
                  { label: 'College Partner', email: 'admin@demo.college.com', password: 'Demo@123' },
                  { label: 'Support/Admin', email: 'support@aarvethu.com', password: 'Demo@123' },
                  { label: 'Super Admin', email: 'superadmin@aarvethu.com', password: 'SuperAdmin@123' },
                ].map((a) => (
                  <button
                    key={a.email}
                    onClick={() => { setEmail(a.email); setPassword(a.password); setError(''); }}
                    className="rounded-xl px-3 py-2.5 text-left text-xs font-semibold border"
                    style={{ background: T.bg, color: T.trust, borderColor: T.border }}
                  >
                    {a.label}
                    <p className="font-normal text-[10px] mt-0.5 truncate" style={{ color: C.muted }}>
                      {a.email}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
             <Field label="Email">
               <TInput
                 value={email}
                 onChange={(e) => setEmail(e.target.value)}
                 placeholder="you@example.com"
                 type="email"
                 autoComplete="email"
               />
             </Field>
             <Field label="Password">
               <TInput
                 value={password}
                 onChange={(e) => setPassword(e.target.value)}
                 placeholder="••••••••"
                 type="password"
                 autoComplete="current-password"
                 onKeyDown={(e) => e.key === 'Enter' && submit()}
               />
             </Field>
 
             <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: C.body }}>
               <input
                 type="checkbox"
                 checked={rememberMe}
                 onChange={(e) => setRememberMe(e.target.checked)}
               />
               Keep me signed in for 30 days
             </label>
 
             <Btn full className="min-h-[44px]" onClick={submit} disabled={busy}>
               {busy ? 'Logging in…' : 'Log in'}
             </Btn>
 
             <button
               onClick={() => setRegisterOpen(true)}
               className="text-sm font-medium block mx-auto pt-1"
               style={{ color: T.trust }}
             >
               Register new applicant profile →
             </button>
           </div>
         </div>
       </div>
 
        {/* Right: brand image panel (hidden on mobile) */}
        <div className="relative hidden md:block w-[44%]">
          <Image
            src={loginImageUrl}
            alt="AARVETHU — one trusted platform for your college journey"
            fill
            priority
            sizes="44vw"
            className="object-cover"
          />
        </div>
 
       <RegisterModal
         open={registerOpen}
         onClose={() => setRegisterOpen(false)}
         onLogin={() => setRegisterOpen(false)}
       />
     </div>
   );
 }
