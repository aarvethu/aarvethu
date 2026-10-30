/** Student Google sign-in + mobile gate: mirrors client/web /login and /verify-mobile
 * (user-directed OTP rework, 2026-10-11). The email-OTP lifecycle stays owned by
 * the web (Vercel) handlers reached via the transport's /auth/email/otp/* routing;
 * Google sign-in posts the native ID token to the same /auth/google/mint mint
 * bridge that the web Student tab uses.
 *
 * Login is Google-first on mobile (user-directed, supersedes the 2026-10-12
 * "Option A" email-OTP-only decision): the native Android Credential Manager /
 * iOS Google Sign-In SDK returns a Google ID-token JWT, which loginWithGoogle()
 * posts to /auth/google/mint. Go mints the AARVETHU bearer session exactly as on
 * the web — including auto-provisioning a new student (500 credits) and the
 * student-only ROLE_MISMATCH guard for accounts registered under another role.
 *
 * Post-login the existing 428 mobile gate (VerifyMobileScreen, Firebase phone)
 * is unchanged: a student whose mobile is not yet verified lands there before
 * reaching the console. Keeping the deep-link redirect intent: see
 * lib/auth-redirect.ts. Branding (logo + position) is centralised in
 * components/ui/Brand.tsx and the AUTH_BRAND config below; the login shows the
 * web login's right-panel illustration (login-illustration.jpg) mid-page on the
 * AUTH_CANVAS background matched to that image, with the official Google button
 * pinned near the bottom (user-directed, 2026-10-30). */
import React, {useEffect, useState} from 'react';
import {Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {LuminaCard} from '@mobile/components/ui/Lumina';
import {BrandLogo, type LogoAlign} from '@mobile/components/ui/Brand';
import {T, L, AUTH_CANVAS, GOOGLE_BRAND} from '@mobile/components/ui/tokens';
import {useAuth} from '@mobile/lib/auth';
import {mobileConfig} from '@mobile/lib/config';
import {googleAuth, googleAuthConfigured} from '@mobile/native/google-auth';
import {authErrorMessage, mobileError, OTP_LENGTH, sanitizeDigits} from '@mobile/lib/auth-form';

/** Single place to control the auth branding: logo height + horizontal
 * alignment, and the spacing above/below it. Edit here to reposition. */
const AUTH_BRAND = {logoHeight: 28, logoAlign: 'left' as LogoAlign, logoTop: 10, logoBottom: 10};

/** Same illustration as the web login's right panel (client/web
 * src/assets/login-illustration.jpg), shown mid-page on mobile; portrait 896×1200. */
const LOGIN_ILLUSTRATION = require('@mobile/assets/login-illustration.jpg');
/** Official multicolour Google "G" (white-button style). In-repo asset — no new
 * runtime dependency (§3.12). */
const GOOGLE_G = require('@mobile/assets/google-g.png');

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
  return <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
    <View style={[styles.brandHeader, {paddingTop: AUTH_BRAND.logoTop, paddingBottom: AUTH_BRAND.logoBottom}]}>
      <BrandLogo size={AUTH_BRAND.logoHeight} align={AUTH_BRAND.logoAlign}/>
    </View>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroller}>
        <LuminaCard>{children}</LuminaCard>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

/** Consent microline — mirrors the web login card footer. Links are not
 * navigable in native, so the policy is named in plain text (the data-use /
 * privacy sentence was removed per user direction 2026-10-30). */
function AuthConsent() {
  return <View style={styles.consentBox}><Text style={styles.consent}>By continuing you agree to our Terms & Conditions and Refund Policy.</Text></View>;
}

/** Official Google sign-in button — white surface, grey hairline, multicolour
 * "G" mark (Google branding guidelines; provider marks are palette-exempt). */
function GoogleButton({onPress, busy}: {onPress: () => void; busy: boolean}) {
  return <Pressable
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
      disabled={busy}
      onPress={onPress}
      style={[styles.google, busy && styles.disabled]}>
    <Image source={GOOGLE_G} style={styles.googleLogo} resizeMode="contain"/>
    <Text style={styles.googleText}>{busy ? 'Signing in…' : 'Continue with Google'}</Text>
  </Pressable>;
}

export function LoginScreen() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const {loginWithGoogle} = useAuth();
  const configured = googleAuthConfigured();

  async function continueWithGoogle() {
    setError('');
    setBusy(true);
    try {
      const credential = await googleAuth.signInWithGoogle();
      if (!credential) {
        setError('Google sign-in is being set up. Please try again later.');
        return;
      }
      await loginWithGoogle(credential.idToken);
    } catch (e) {
      setError(authErrorMessage(e, 'Login failed'));
    } finally {
      setBusy(false);
    }
  }

  return <SafeAreaView style={[styles.screen, styles.loginScreen]} edges={['top', 'bottom']}>
    <View style={[styles.brandHeader, {paddingTop: AUTH_BRAND.logoTop, paddingBottom: AUTH_BRAND.logoBottom}]}>
      <BrandLogo size={AUTH_BRAND.logoHeight} align={AUTH_BRAND.logoAlign}/>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.loginScroller}>
      <View style={styles.loginIntro}>
        <AuthTitle>Welcome back</AuthTitle>
        <AuthCopy>Sign in with Google to continue.</AuthCopy>
      </View>
      <View style={styles.illustrationWrap}>
        <Image source={LOGIN_ILLUSTRATION} style={styles.illustration} resizeMode="contain" accessibilityLabel="AARVETHU — one trusted platform for your college journey"/>
      </View>
      <View style={styles.loginAction}>
        <AuthError message={error}/>
        {configured
          ? <GoogleButton busy={busy} onPress={() => {void continueWithGoogle();}}/>
          : <View style={styles.noticeBox}><Text style={styles.noticeText}>Google sign-in is being set up. Please check back soon.</Text></View>}
        <AuthConsent/>
      </View>
    </ScrollView>
  </SafeAreaView>;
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
    {mobileConfig.otpMock?.enabled && <AuthCopy>Sandbox mode — enter {mobileConfig.otpMock.devCode} to verify.</AuthCopy>}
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
  brandHeader: {paddingHorizontal: 20},
  // Student login: canvas matched to the illustration's own background so it
  // blends, content top → image middle (flex:1) → action pinned near the bottom.
  loginScreen: {backgroundColor: AUTH_CANVAS},
  loginScroller: {flexGrow: 1, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20},
  loginIntro: {alignItems: 'center'},
  illustrationWrap: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16, minHeight: 180},
  illustration: {width: '100%', height: '100%'},
  loginAction: {gap: 4},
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
  google: {height: 50, borderRadius: 14, backgroundColor: T.surface, borderWidth: 1, borderColor: GOOGLE_BRAND.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18, gap: 10},
  googleLogo: {width: 20, height: 20},
  googleText: {color: GOOGLE_BRAND.text, fontWeight: '600', fontSize: 15},
  noticeBox: {borderRadius: 12, borderWidth: 1, borderColor: T.border, backgroundColor: T.surface, paddingHorizontal: 12, paddingVertical: 14, marginTop: 18},
  noticeText: {fontSize: 13, color: T.body, textAlign: 'center'},
  disabled: {opacity: 0.5},
  linkRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, gap: 12},
  linkHit: {paddingVertical: 6},
  link: {color: T.trust, fontWeight: '600', fontSize: 14},
  consentBox: {borderTopWidth: 1, borderTopColor: T.border, marginTop: 20, paddingTop: 14},
  consent: {fontSize: 11, lineHeight: 17, color: T.muted, textAlign: 'center'},
});