/** Student OTP entry: client/web/src/lib/auth-context.tsx and identity/handler.go. */
import React, {useState} from 'react';
import {Alert, Pressable, StyleSheet, Switch, Text, TextInput, View} from 'react-native';
import {LuminaCard, LuminaScreen} from '@mobile/components/ui/Lumina';
import {T} from '@mobile/components/ui/tokens';
import {useAuth} from '@mobile/lib/auth';
import {request} from '@mobile/lib/request';

function Field({label, value, onChangeText, keyboardType = 'default'}: {label: string; value: string; onChangeText: (value: string) => void; keyboardType?: 'default' | 'phone-pad' | 'number-pad'}) {
  return <View><Text style={styles.label}>{label}</Text><TextInput style={styles.input} value={value} onChangeText={onChangeText} keyboardType={keyboardType} autoCapitalize="none"/></View>;
}
function Action({label, onPress, disabled}: {label: string; onPress: () => void; disabled?: boolean}) {
  return <Pressable style={[styles.action, disabled && styles.disabled]} accessibilityRole="button" disabled={disabled} onPress={onPress}><Text style={styles.actionText}>{label}</Text></Pressable>;
}
async function sendOtp(mobile: string) {
  if (!/^\d{10}$/.test(mobile)) {throw new Error('Enter a valid 10-digit mobile number');}
  await request('/auth/otp/request', {method: 'POST', body: JSON.stringify({mobile})});
}

export function LoginScreen({navigation}: any) {
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const {loginWithOtp} = useAuth();
  async function submit() {
    setBusy(true);
    try {
      if (!sent) {await sendOtp(mobile); setSent(true);}
      else {await loginWithOtp(mobile, otp);}
    } catch (error) {Alert.alert('Sign in', error instanceof Error ? error.message : 'Please try again');}
    finally {setBusy(false);}
  }
  return <LuminaScreen dock={false}><LuminaCard><Text style={styles.brand}>AARVETHU</Text><Text style={styles.title}>Welcome back</Text><Text style={styles.copy}>Sign in with your mobile number and OTP.</Text><Field label="Mobile number" value={mobile} onChangeText={setMobile} keyboardType="phone-pad"/>{sent && <Field label="OTP" value={otp} onChangeText={setOtp} keyboardType="number-pad"/>}<Action label={busy ? 'Please wait…' : sent ? 'Verify OTP' : 'Send OTP'} disabled={busy} onPress={() => {void submit();}}/>{sent && <Pressable onPress={() => {void sendOtp(mobile).catch(error => Alert.alert('OTP', String(error)));}}><Text style={styles.link}>Resend OTP</Text></Pressable>}<Pressable onPress={() => navigation.navigate('Register')}><Text style={styles.link}>Create student account</Text></Pressable></LuminaCard></LuminaScreen>;
}

export function RegisterScreen() {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [state, setState] = useState('');
  const [city, setCity] = useState('');
  const [preferredCourse, setPreferredCourse] = useState('');
  const [consent, setConsent] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const {register} = useAuth();
  async function submit() {
    setBusy(true);
    try {
      if (!name.trim()) {throw new Error('Enter your name');}
      if (!consent) {throw new Error('Consent is required');}
      if (!sent) {await sendOtp(mobile); setSent(true);}
      else {await register({name, mobile, otp, state, city, preferredCourse, consent});}
    } catch (error) {Alert.alert('Registration', error instanceof Error ? error.message : 'Please try again');}
    finally {setBusy(false);}
  }
  return <LuminaScreen dock={false}><LuminaCard><Text style={styles.title}>Create your account</Text><Field label="Name" value={name} onChangeText={setName}/><Field label="Mobile number" value={mobile} onChangeText={setMobile} keyboardType="phone-pad"/><Field label="State" value={state} onChangeText={setState}/><Field label="City" value={city} onChangeText={setCity}/><Field label="Preferred course" value={preferredCourse} onChangeText={setPreferredCourse}/>{sent && <Field label="OTP" value={otp} onChangeText={setOtp} keyboardType="number-pad"/>}<View style={styles.consent}><Text style={styles.copy}>I agree to the terms and privacy policy</Text><Switch value={consent} onValueChange={setConsent}/></View><Action label={busy ? 'Please wait…' : sent ? 'Verify & register' : 'Send OTP'} onPress={() => {void submit();}} disabled={busy}/></LuminaCard></LuminaScreen>;
}

const styles = StyleSheet.create({brand: {fontSize: 13, fontWeight: '800', letterSpacing: 2, color: T.trust}, title: {fontSize: 28, fontWeight: '700', color: T.ink, marginBottom: 10}, copy: {fontSize: 14, color: T.body, lineHeight: 21, marginBottom: 12}, label: {fontSize: 12, fontWeight: '700', color: T.body, marginTop: 10, marginBottom: 6}, input: {height: 48, borderWidth: 1, borderColor: T.border, borderRadius: 14, paddingHorizontal: 14, color: T.ink}, action: {height: 48, borderRadius: 14, backgroundColor: T.action, alignItems: 'center', justifyContent: 'center', marginTop: 18}, actionText: {color: T.surface, fontWeight: '700'}, disabled: {opacity: 0.5}, link: {color: T.trust, marginTop: 18, fontWeight: '600'}, consent: {minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}});
