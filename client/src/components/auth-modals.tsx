 // auth-modals.tsx — LoginModal + RegisterModal ported from the reference
 // (reference lines 692–709). Themed via tokens (navy/white per Phase 0 §0.10).
 'use client';
 import React, { useState } from 'react';
 import { useRouter } from 'next/navigation';
 import { C } from '@/lib/tokens';
 import { Modal, Btn, Field, TInput } from '@/components/ui';
 import { useAuth } from '@/lib/auth-context';
 
 const DEMO_ACCOUNTS = [
   { label: 'Student', email: 'student@demo.aarvethu.com', password: 'Demo@123' },
   { label: 'College Partner', email: 'admin@demo.college.com', password: 'Demo@123' },
   { label: 'Support/Admin', email: 'support@aarvethu.com', password: 'Demo@123' },
   { label: 'Super Admin', email: 'superadmin@aarvethu.com', password: 'SuperAdmin@123' },
 ];
 
 export function LoginModal({
   open,
   onClose,
   onRegister,
 }: {
   open: boolean;
   onClose: () => void;
   onRegister: () => void;
 }) {
   const { login } = useAuth();
   const router = useRouter();
   const [email, setEmail] = useState('');
   const [password, setPassword] = useState('');
   const [error, setError] = useState('');
   const [busy, setBusy] = useState(false);
 
   const homeMap: Record<string, string> = {
     student: '/dashboard',
     college: '/college/dashboard',
     admin: '/admin/dashboard',
     support: '/support/dashboard',
   };
 
   const submit = async () => {
     setError('');
     setBusy(true);
     try {
       const user = await login(email, password);
       onClose();
       if (user) router.push(homeMap[user.role] || '/');
     } catch (e) {
       setError((e as { body?: { error?: string } })?.body?.error || 'Login failed');
     } finally {
       setBusy(false);
     }
   };
 
   return (
     <Modal open={open} onClose={onClose} title="Log in to AARVETHU">
       <p className="text-xs mb-4" style={{ color: C.body }}>
         Demo/sandbox build — tap a role to autofill its demo credentials.
       </p>
       <div className="grid grid-cols-2 gap-2 mb-5">
         {DEMO_ACCOUNTS.map((a) => (
           <button
             key={a.email}
             onClick={() => {
               setEmail(a.email);
               setPassword(a.password);
             }}
             className="rounded-xl px-3 py-2.5 text-left text-xs font-semibold"
             style={{ background: T.sand, color: T.midnight }}
           >
             {a.label}
             <p className="font-normal text-[10px] mt-0.5" style={{ color: C.faint }}>
               {a.email}
             </p>
           </button>
         ))}
       </div>
       {error && (
         <p className="text-xs mb-3" style={{ color: C.danger }}>
           {error}
         </p>
       )}
       <div className="space-y-3">
         <TInput
           value={email}
           onChange={(e) => setEmail(e.target.value)}
           placeholder="Email"
         />
         <TInput
           value={password}
           onChange={(e) => setPassword(e.target.value)}
           placeholder="Password"
           type="password"
           onKeyDown={(e) => e.key === 'Enter' && submit()}
         />
         <Btn className="w-full" onClick={submit} disabled={busy}>
           {busy ? 'Logging in…' : 'Log in'}
         </Btn>
         <button
           onClick={onRegister}
           className="text-xs font-medium block mx-auto pt-1"
           style={{ color: T.jade }}
         >
           New student? Create an account
         </button>
       </div>
     </Modal>
   );
 }
 
 export function RegisterModal({
   open,
   onClose,
   onLogin,
 }: {
   open: boolean;
   onClose: () => void;
   onLogin: () => void;
 }) {
   const { register } = useAuth();
   const router = useRouter();
   const blank = {
     fullName: '',
     email: '',
     mobile: '',
     password: '',
     confirmPassword: '',
     dob: '',
     state: '',
     city: '',
     preferredCourse: '',
     consent: false,
   };
   const [form, setForm] = useState(blank);
   const [error, setError] = useState('');
   const [busy, setBusy] = useState(false);
   const set = (k: keyof typeof blank, v: string | boolean) =>
     setForm((f) => ({ ...f, [k]: v }));
 
   if (!open) return null;
 
   const submit = async () => {
     setError('');
     if (!form.fullName || !form.email) {
       setError('Name and email are required.');
       return;
     }
     if (form.password !== form.confirmPassword) {
       setError('Passwords do not match.');
       return;
     }
     if (!form.consent) {
       setError('Please agree to the terms to create an account.');
       return;
     }
     setBusy(true);
     try {
       await register({
         email: form.email,
         password: form.password,
         mobile: form.mobile || undefined,
         name: form.fullName,
         dob: form.dob || undefined,
         state: form.state || undefined,
         city: form.city || undefined,
         preferredCourse: form.preferredCourse || undefined,
         consent: form.consent,
       });
       onClose();
       router.push('/dashboard');
     } catch (e) {
       setError((e as { body?: { error?: string } })?.body?.error || 'Registration failed');
     } finally {
       setBusy(false);
     }
   };
 
   return (
     <Modal open onClose={onClose} title="Create your AARVETHU student account" wide>
       {error && (
         <p className="text-xs mb-3" style={{ color: C.danger }}>
           {error}
         </p>
       )}
       <div className="grid md:grid-cols-2 gap-3">
         <Field label="Full name">
           <TInput
             value={form.fullName}
             onChange={(e) => set('fullName', e.target.value)}
           />
         </Field>
         <Field label="Email">
           <TInput
             value={form.email}
             onChange={(e) => set('email', e.target.value)}
             type="email"
           />
         </Field>
         <Field label="Mobile number (India)">
           <TInput
             value={form.mobile}
             onChange={(e) => set('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
             placeholder="10-digit mobile"
           />
         </Field>
         <Field label="Date of birth">
           <TInput
             value={form.dob}
             onChange={(e) => set('dob', e.target.value)}
             type="date"
           />
         </Field>
         <Field label="Password">
           <TInput
             value={form.password}
             onChange={(e) => set('password', e.target.value)}
             type="password"
           />
         </Field>
         <Field label="Confirm password">
           <TInput
             value={form.confirmPassword}
             onChange={(e) => set('confirmPassword', e.target.value)}
             type="password"
           />
         </Field>
         <Field label="State">
           <TInput
             value={form.state}
             onChange={(e) => set('state', e.target.value)}
           />
         </Field>
         <Field label="City">
           <TInput value={form.city} onChange={(e) => set('city', e.target.value)} />
         </Field>
         <Field label="Preferred course">
           <TInput
             value={form.preferredCourse}
             onChange={(e) => set('preferredCourse', e.target.value)}
             placeholder="e.g. B.Tech CSE"
           />
         </Field>
       </div>
       <label className="flex items-start gap-2 text-xs mt-4" style={{ color: C.body }}>
         <input
           type="checkbox"
           checked={form.consent}
           onChange={(e) => set('consent', e.target.checked)}
         />
         <span>
           I agree to AARVETHU&apos;s terms, privacy policy, and consent to process my
           academic information for college matching and applications.
         </span>
       </label>
       <div className="flex justify-end gap-2 mt-5">
         <Btn variant="ghost" onClick={() => onLogin()}>
           Back to login
         </Btn>
         <Btn onClick={submit} disabled={busy}>
           {busy ? 'Creating…' : 'Create account'}
         </Btn>
       </div>
     </Modal>
   );
 }

(End of file - total 264 lines)