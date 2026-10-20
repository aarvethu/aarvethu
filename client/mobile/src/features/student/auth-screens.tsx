/** Student email+OTP entry + mobile gate: mirrors client/web /login and /verify-mobile
 * (user-directed OTP rework, 2026-10-11). The OTP lifecycle is owned by the web
 * (Vercel) handlers reached via the transport's /auth/email/otp/* routing.
 *
 * Login is email→OTP ONLY on mobile (user-directed 2026-10-12 "Option A"): there
 * is no Google button — the web /login Student tab is Google-first (GIS), but
 * the app promises one student credential path proven by mailbox. This is
 * intentionally NOT a ditto; do NOT add Google GIS to RN (the OAuth redirect
 * would need a custom-tabs path that is out of scope per AGENTS.md §0.2).
 * Keeping the deep-link redirect intent: see lib/auth-redirect.ts. Branding
 * (logo + position) is centralised in components/ui/Brand.tsx and the AUTH_BRAND
 * config below so re-positioning is a one-line change. */
import React, {useEffect, useState} from 'react';
import {KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {LuminaCard} from '@mobile/components/ui/Lumina';
import {BrandLogo, type LogoAlign} from '@mobile/components/ui/Brand';
import {T, L} from '@mobile/components/ui/tokens';
import {useAuth} from '@mobile/lib/auth';
import {emailError} from '@mobile/lib/email';
import {authErrorMessage, mobileError, OTP_LENGTH, sanitizeDigits} from '@mobile/lib/auth-form';

/** Single place to control the auth branding: logo height + horizontal
 * alignment, and the spacing above/below it. Edit here to reposition. */
const AUTH_BRAND = {logoHeight: 84, logoAlign: 'center' as LogoAlign, logoTop: 30, logoBottom: 30};

const RESEND_SECONDS = 60;

function AuthTitle({children}: {children: React.ReactNode}) {
  return <Text style={styles.title}>{children}</Text>;
}
function AuthCopy({children}: {children: React.ReactNode}) {
  return <Text style={styles.copy}>{children}</Text>;
}
function AuthError({message}: {message: string}) {
  if (!message) return null;
  return <View style={styles.errorBox}><Text style={styles.errorText}>{message}</Text></View>;
}
function AuthButton({label, onPress, disabled, busy}: {label: string; onPress: () => void; disabled?: boolean; busy?: boolean}) {
  return <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={onPress} style={[styles.action, (disabled || busy) && styles.disabled]}><Text style={styles.actionText}>{busy ? 'Please wait…' : label}</Text></Pressable>;
}
function AuthLink({label, onPress, disabled}: {label: string; onPress: () => void; disabled?: boolean}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={styles.linkHit}><Text style={[styles.link, disabled && styles.disabled]}>{label}</Text></Pressable>;
}
function Field({label, value, onChangeText, onBlur, placeholder, keyboardType, autoComplete, editable, error}: {
  label: string; value: string; onChangeText: (value: string) => void; onBlur?: () => void; placeholder?: string;
  keyboardType?: 'default' | 'email-address' | 'number-pad' | 'phone-pad'; autoComplete?: 'email' | 'one-time-code' | 'tel'; editable?: boolean; error?: string;
}) {
  return <View><Text style={styles.label}>{label}</Text><TextInput
      style={[styles.input, !editable && styles.inputDisabled, !!error && styles.inputError]}
      value={value}
      onChangeText={onChangeText}
      onBlur={onBlur}
      placeholder={placeholder}
      placeholderTextColor={T.muted}
      keyboardType={keyboardType}
      autoComplete={autoComplete}
      autoCapitalize="none"
      autoCorrect={false}
      editable={editable}
    />{!!error && <Text style={styles.fieldError}>{error}</Text>}</View>;
}

/** Shared full-bleed auth layout: controllable brand zone on top, form card
 * below, centered vertically so short surfaces still sit comfortably. */
function AuthScaffold({children}: {children: React.ReactNode}) {
  return <SafeAreaView style={styles.screen} edges={['top', 'bottom']}><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroller}>
      <View style={{marginTop: AUTH_BRAND.logoTop, marginBottom: AUTH_BRAND.logoBottom}}><BrandLogo size={AUTH_BRAND.logoHeight} align={AUTH_BRAND.logoAlign}/></View>
      <LuminaCard>{children}</LuminaCard>
    </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

/** Consent microline — mirrors the web login card footer. Links are not
 * navigable in native, so the policy URLs are named in plain text. */
function AuthConsent() {
  return <View style={styles.consentBox}><Text style={styles.consent}>By continuing you agree to our Terms & Conditions and Refund Policy. We use your email, OTP verification and basic device info only to verify you and prevent misuse. How we protect your data → aarvethu.in/privacy</Text></View>;
}

export function LoginScreen() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [error, setError] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const {requestEmailOtp, loginWithEmailOtp} = useAuth();

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(s => s - 1), 1000);
    return () => {clearTimeout(timer);};
  }, [resendIn]);
  const startResend = () => setResendIn(RESEND_SECONDS);

  function onEmailChange(value: string) {
    setEmail(value);
    setEmailTouched(false);
    if (step === 'otp') {setStep('email'); setOtp(''); setResendIn(0);}
    setError('');
  }

  async function continueEmail() {
    setError('');
    const shapeError = emailError(email, true);
    if (shapeError) {setEmailTouched(true); setError(shapeError); return;}
    setBusy(true);
    try {
      await requestEmailOtp(email, 'student');
      setStep('otp');
      startResend();
    } catch (e) {setError(authErrorMessage(e, 'Could not continue'));}
    finally {setBusy(false);}
  }

  async function resend() {
    if (resendIn > 0 || busy) return;
    setError('');
    setBusy(true);
    try {await requestEmailOtp(email, 'student'); startResend();}
    catch (e) {setError(authErrorMessage(e, 'Could not resend the code'));}
    finally {setBusy(false);}
  }

  async function verify() {
    setError('');
    if (!otp) {setError('Enter the code sent to your email.'); return;}
    setBusy(true);
    try {await loginWithEmailOtp(email, 'student', otp);}
    catch (e) {setError(authErrorMessage(e, 'Login failed')); setBusy(false);}
  }

  const emailShapeError = emailTouched ? emailError(email) : '';

  return <AuthScaffold>
    <AuthTitle>Welcome back</AuthTitle>
    {step === 'email' ? <AuthCopy>Sign in with your email — we'll send a one-time code.</AuthCopy> : <AuthCopy>We've emailed a code to <Text style={styles.em}>{email}</Text>. New here? A student account is created automatically when you verify.</AuthCopy>}
    <AuthError message={error}/>
    {step === 'email' ? (
      <>
        <Field label="Email" value={email} onChangeText={onEmailChange} onBlur={() => {setEmailTouched(true);}} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" error={emailShapeError || undefined}/>
        <AuthButton label="Continue" onPress={() => {void continueEmail();}} disabled={busy} busy={busy}/>
      </>
    ) : (
      <>
        <Field label="Verification code" value={otp} onChangeText={value => {setOtp(sanitizeDigits(value, OTP_LENGTH)); setError('');}} placeholder={`Enter the ${OTP_LENGTH}-digit code`} keyboardType="number-pad" autoComplete="one-time-code"/>
        <AuthCopy>Never share this code. AARVETHU staff will never call to ask for it.</AuthCopy>
        <AuthButton label="Verify & continue" onPress={() => {void verify();}} disabled={busy} busy={busy}/>
        <View style={styles.linkRow}>
          <AuthLink label={resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'} onPress={() => {void resend();}} disabled={resendIn > 0}/>
          <AuthLink label="Use a different email" onPress={() => {setStep('email'); setOtp(''); setResendIn(0); setError('');}}/>
        </View>
      </>
    )}
    <AuthConsent/>
  </AuthScaffold>;
}

export function VerifyMobileScreen() {
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [mobileTouched, setMobileTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const {requestStudentMobile, verifyStudentMobile, logout} = useAuth();

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(s => s - 1), 1000);
    return () => {clearTimeout(timer);};
  }, [resendIn]);
  const startResend = () => setResendIn(RESEND_SECONDS);

  function onMobileChange(value: string) {
    setMobile(sanitizeDigits(value, 10));
    setMobileTouched(false);
    if (sent) {setSent(false); setOtp(''); setResendIn(0);}
    setError('');
  }

  async function sendOtp() {
    setError('');
    const shapeError = mobileError(mobile, true);
    if (shapeError) {setMobileTouched(true); setError(shapeError); return;}
    setBusy(true);
    try {await requestStudentMobile(mobile); setSent(true); startResend();}
    catch (e) {setError(authErrorMessage(e, 'Could not send the code'));}
    finally {setBusy(false);}
  }

  async function verify() {
    setError('');
    if (!otp) {setError('Enter the code sent to your mobile.'); return;}
    setBusy(true);
    try {await verifyStudentMobile(mobile, otp);}
    catch (e) {setError(authErrorMessage(e, 'Verification failed')); setBusy(false);}
  }

  const mobileShapeError = mobileTouched ? mobileError(mobile) : '';

  return <AuthScaffold>
    <AuthTitle>Verify your mobile</AuthTitle>
    <AuthCopy>We need a verified mobile number (10-digit, starting 6–9) before you can use the platform.</AuthCopy>
    <AuthError message={error}/>
    <Field label="Mobile number" value={mobile} onChangeText={onMobileChange} onBlur={() => {setMobileTouched(true);}} placeholder="10-digit mobile" keyboardType="phone-pad" autoComplete="tel" editable={!sent} error={mobileShapeError || undefined}/>
    {sent ? (
      <>
        <Field label="Verification code" value={otp} onChangeText={value => {setOtp(sanitizeDigits(value, OTP_LENGTH)); setError('');}} placeholder={`Enter the ${OTP_LENGTH}-digit code`} keyboardType="number-pad" autoComplete="one-time-code"/>
        <AuthButton label="Verify mobile" onPress={() => {void verify();}} disabled={busy} busy={busy}/>
        <View style={styles.linkRow}><AuthLink label={resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'} onPress={() => {void sendOtp();}} disabled={resendIn > 0}/><AuthLink label="Sign out" onPress={() => {void logout();}}/></View>
      </>
    ) : (
      <AuthButton label="Send code" onPress={() => {void sendOtp();}} disabled={busy} busy={busy}/>
    )}
  </AuthScaffold>;
}

const ERROR_BG = 'hsla(0, 84.2%, 60.2%, 0.1)';
const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: L.background},
  flex: {flex: 1},
  scroller: {flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 28},
  title: {fontSize: 26, fontWeight: '700', color: T.ink, textAlign: 'center'},
  copy: {fontSize: 14, color: T.body, lineHeight: 21, textAlign: 'center', marginTop: 8, marginBottom: 4},
  em: {fontWeight: '600', color: T.ink},
  errorBox: {borderRadius: 12, borderWidth: 1, borderColor: ERROR_BG, backgroundColor: ERROR_BG, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12},
  errorText: {fontSize: 13, color: L.destructive, fontWeight: '600', textAlign: 'center'},
  label: {fontSize: 12, fontWeight: '700', color: T.body, marginTop: 16, marginBottom: 6},
  input: {height: 48, borderWidth: 1, borderColor: T.border, borderRadius: 14, paddingHorizontal: 14, color: T.ink, backgroundColor: T.surface},
  inputDisabled: {opacity: 0.55},
  inputError: {borderColor: L.destructive},
  fieldError: {fontSize: 12, color: L.destructive, marginTop: 6},
  action: {height: 48, borderRadius: 14, backgroundColor: T.action, alignItems: 'center', justifyContent: 'center', marginTop: 18},
  actionText: {color: T.surface, fontWeight: '700'},
  disabled: {opacity: 0.5},
  linkRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, gap: 12},
  linkHit: {paddingVertical: 6},
  link: {color: T.trust, fontWeight: '600', fontSize: 14},
  consentBox: {borderTopWidth: 1, borderTopColor: T.border, marginTop: 20, paddingTop: 14},
  consent: {fontSize: 11, lineHeight: 17, color: T.muted, textAlign: 'center'},
});