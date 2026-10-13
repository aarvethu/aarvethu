/** Student email+OTP entry + mobile gate: mirrors client/web /login and /verify-mobile
 * (user-directed OTP rework, 2026-10-11). The OTP lifecycle is owned by the web
 * (Vercel) handlers reached via the transport's /auth/email/otp/* routing. */
import React, {useState} from 'react';
import {Alert, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {LuminaCard, LuminaScreen} from '@mobile/components/ui/Lumina';
import {T} from '@mobile/components/ui/tokens';
import {useAuth} from '@mobile/lib/auth';
import {isEmailShape} from '@mobile/lib/email';

const MOBILE_RE = /^[6-9]\d{9}$/;

function Field({label, value, onChangeText, keyboardType = 'default', editable = true}: {label: string; value: string; onChangeText: (value: string) => void; keyboardType?: 'default' | 'phone-pad' | 'number-pad' | 'email-address'; editable?: boolean}) {
  return <View><Text style={styles.label}>{label}</Text><TextInput style={[styles.input, !editable && styles.inputDisabled]} value={value} onChangeText={onChangeText} keyboardType={keyboardType} autoCapitalize="none" editable={editable}/></View>;
}
function Action({label, onPress, disabled}: {label: string; onPress: () => void; disabled?: boolean}) {
  return <Pressable style={[styles.action, disabled && styles.disabled]} accessibilityRole="button" disabled={disabled} onPress={onPress}><Text style={styles.actionText}>{label}</Text></Pressable>;
}

export function LoginScreen() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const {requestEmailOtp, loginWithEmailOtp} = useAuth();
  async function submit() {
    setBusy(true);
    try {
      if (!isEmailShape(email)) {throw new Error('Enter a valid email address');}
      if (!sent) {await requestEmailOtp(email, 'student'); setSent(true);}
      else {await loginWithEmailOtp(email, 'student', otp);}
    } catch (error) {Alert.alert('Sign in', error instanceof Error ? error.message : 'Please try again');}
    finally {setBusy(false);}
  }
  return <LuminaScreen dock={false}><LuminaCard><Text style={styles.brand}>AARVETHU</Text><Text style={styles.title}>Welcome back</Text><Text style={styles.copy}>Sign in with your email — we&apos;ll send a one-time code.</Text><Field label="Email" value={email} onChangeText={value => {setEmail(value); setSent(false);}} keyboardType="email-address" editable={!sent}/>{sent && <Field label="Verification code" value={otp} onChangeText={setOtp} keyboardType="number-pad"/>}{sent && <Text style={styles.copy}>New here? A student account is created automatically when you verify.</Text>}<Action label={busy ? 'Please wait…' : sent ? 'Verify & continue' : 'Continue'} disabled={busy} onPress={() => {void submit();}}/>{sent && <Pressable onPress={() => {void requestEmailOtp(email, 'student').catch(error => Alert.alert('OTP', String(error)));}}><Text style={styles.link}>Resend code</Text></Pressable>}</LuminaCard></LuminaScreen>;
}

export function VerifyMobileScreen() {
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const {requestStudentMobile, verifyStudentMobile, logout} = useAuth();
  async function submit() {
    setBusy(true);
    try {
      if (!MOBILE_RE.test(mobile)) {throw new Error('Enter a valid 10-digit Indian mobile number');}
      if (!sent) {await requestStudentMobile(mobile); setSent(true);}
      else {await verifyStudentMobile(mobile, otp);}
    } catch (error) {Alert.alert('Verify mobile', error instanceof Error ? error.message : 'Please try again');}
    finally {setBusy(false);}
  }
  return <LuminaScreen dock={false}><LuminaCard><Text style={styles.brand}>AARVETHU</Text><Text style={styles.title}>Verify your mobile</Text><Text style={styles.copy}>We need a verified mobile number before you can use the platform.</Text><Field label="Mobile number" value={mobile} onChangeText={value => {setMobile(value); setSent(false);}} keyboardType="phone-pad" editable={!sent}/>{sent && <Field label="Verification code" value={otp} onChangeText={setOtp} keyboardType="number-pad"/>}<Action label={busy ? 'Please wait…' : sent ? 'Verify mobile' : 'Send code'} disabled={busy} onPress={() => {void submit();}}/><Pressable onPress={() => {void logout();}}><Text style={styles.link}>Sign out</Text></Pressable></LuminaCard></LuminaScreen>;
}

const styles = StyleSheet.create({brand: {fontSize: 13, fontWeight: '800', letterSpacing: 2, color: T.trust}, title: {fontSize: 28, fontWeight: '700', color: T.ink, marginBottom: 10}, copy: {fontSize: 14, color: T.body, lineHeight: 21, marginBottom: 12}, label: {fontSize: 12, fontWeight: '700', color: T.body, marginTop: 10, marginBottom: 6}, input: {height: 48, borderWidth: 1, borderColor: T.border, borderRadius: 14, paddingHorizontal: 14, color: T.ink}, inputDisabled: {opacity: 0.6}, action: {height: 48, borderRadius: 14, backgroundColor: T.action, alignItems: 'center', justifyContent: 'center', marginTop: 18}, actionText: {color: T.surface, fontWeight: '700'}, disabled: {opacity: 0.5}, link: {color: T.trust, marginTop: 18, fontWeight: '600'}});
