/** Admissions flow: client/web/src/components/apply-wizard.tsx, ARCHITECTURE.md §14. */
import React, {useEffect, useMemo, useState} from 'react';
import {Alert, Pressable, StyleSheet, Switch, Text, TextInput, View} from 'react-native';
import {LuminaBadge, LuminaCard, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {T} from '@mobile/components/ui/tokens';
import {MAX_COLLEGE_APPLICATION_FEE, validPct} from '@mobile/lib/admissions-constants';
import {useCollegeDetail, useCreateApplication, useEligibilityCheck, useLegalDoc, usePayApplication, useSaveDraft, useStudentProfile} from './hooks';
import {request} from '@mobile/lib/request';

const labels = ['Course', 'Eligibility', 'Your details', 'Application fee', 'Review & finish'];
// Web parity (apply-wizard.tsx): the college application fee is clamped to the
// server cap and the platform adds a flat ₹250 on top.
const PLATFORM_FEE = 250;
type Course = {id: string; name: string; degree?: string; shortform?: string; branch?: string; eligibility?: string; fees?: {tuition?: number}; admission_open?: boolean};
type Draft = {step: number; form_data?: {tenth?: string; twelfth?: string}};

export function ApplyScreen({route, navigation}: any) {
  const collegeId: string = route.params?.collegeId || '';
  const {data} = useCollegeDetail(collegeId);
  const {data: profileData} = useStudentProfile();
  const {data: termsDoc} = useLegalDoc('terms');
  const {data: refundDoc} = useLegalDoc('refund_policy');
  const courses: Course[] = useMemo(() => data?.college?.courses || [], [data?.college?.courses]);
  const collegeFee = Math.min(MAX_COLLEGE_APPLICATION_FEE, Math.round(Number(data?.college?.admission?.application_fee) || 0));
  const appFee = collegeFee + PLATFORM_FEE;
  const [courseId, setCourseId] = useState(route.params?.courseId || '');
  const [step, setStep] = useState(0);
  const [tenth, setTenth] = useState('');
  const [twelfth, setTwelfth] = useState('');
  const [eligible, setEligible] = useState(false);
  const [accuracy, setAccuracy] = useState(false);
  const [paymentConsent, setPaymentConsent] = useState(false);
  const [createdId, setCreatedId] = useState('');
  const [paid, setPaid] = useState(false);
  const eligibility = useEligibilityCheck();
  const draft = useSaveDraft();
  const create = useCreateApplication();
  const pay = usePayApplication();
  const course = courses.find(item => item.id === courseId);

  // Prefill from the live student profile (web parity), then load any draft.
  useEffect(() => {const academic = profileData?.profile?.academic; if (academic?.tenth) {setTenth(String(academic.tenth));} if (academic?.twelfth) {setTwelfth(String(academic.twelfth));}}, [profileData]);
  useEffect(() => {
    if (!courseId && courses.length) {setCourseId(courses[0].id);}
  }, [courseId, courses]);
  useEffect(() => {
    if (!collegeId || !courseId) {return;}
    request<Draft>(`/applications/draft?college_id=${encodeURIComponent(collegeId)}&course_id=${encodeURIComponent(courseId)}`)
      .then(value => {setStep(Math.min(3, Math.max(0, value.step || 0))); if (value.form_data?.tenth) {setTenth(value.form_data.tenth);} if (value.form_data?.twelfth) {setTwelfth(value.form_data.twelfth);}})
      .catch(() => undefined);
  }, [collegeId, courseId]);

  async function save(next: number) {
    await draft.mutateAsync({college_id: collegeId, course_id: courseId, step: next, data: {tenth, twelfth}});
    setStep(next);
  }
  async function next() {
    try {
      if (!courseId) {throw new Error('Choose a course.');}
      if (step === 1 && !eligible) {throw new Error('Confirm the eligibility result first.');}
      if (step === 2 && (!validPct(tenth) || !validPct(twelfth))) {throw new Error('Enter valid Class 10 and 12 percentages.');}
      if (step === 3) {
        if (!accuracy || !paymentConsent) {throw new Error('Confirm accuracy and mock payment consent.');}
        const app = createdId ? {id: createdId} : await create.mutateAsync({college_id: collegeId, course_id: courseId, terms_version: termsDoc?.version, refund_version: refundDoc?.version}) as {id: string};
        setCreatedId(app.id);
        const result = await pay.mutateAsync({application_id: app.id, type: 'application_fee', method: 'UPI', outcome: 'success', consent: true}) as {status: string};
        if (result.status !== 'paid') {throw new Error('Payment did not complete. You can retry.');}
        setPaid(true);
        setStep(4);
        return;
      }
      if (step === 4) {
        if (!paid) {throw new Error('Complete the application fee step first.');}
        await request(`/applications/draft?college_id=${encodeURIComponent(collegeId)}&course_id=${encodeURIComponent(courseId)}`, {method: 'DELETE'});
        navigation.navigate('Portal', {screen: 'StudentPortal', params: {screen: 'Applications'}});
        return;
      }
      await save(step + 1);
    } catch (error) {Alert.alert('Application', error instanceof Error ? error.message : 'Please try again.');}
  }
  async function checkEligibility() {
    try {
      const result = await eligibility.mutateAsync({college_id: collegeId, course_id: courseId});
      setEligible(Boolean(result.eligible));
    } catch (error) {Alert.alert('Eligibility', error instanceof Error ? error.message : 'Could not check eligibility.');}
  }
  const busy = draft.isPending || create.isPending || pay.isPending || eligibility.isPending;
  return <LuminaScreen><LuminaCard><Text style={styles.title}>Application</Text><Text style={styles.sub}>Step {step + 1} of 5 · {labels[step]}</Text><View style={styles.progress}><View style={[styles.fill, {width: `${(step + 1) * 20}%`}]}/></View>
    {step === 0 && <><SectionTitle>CHOOSE A COURSE</SectionTitle>{courses.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{selected: courseId === item.id}} onPress={() => {setCourseId(item.id); setEligible(false);}} style={[styles.choice, courseId === item.id && styles.selected]}><Text style={styles.choiceText}>{item.degree && item.shortform ? `${item.degree} ${item.shortform}` : item.name}</Text>{item.branch ? <Text style={styles.sub}>{item.branch}</Text> : null}<Text style={styles.sub}>₹{item.fees?.tuition?.toLocaleString() || '—'} tuition</Text></Pressable>)}</>}
    {step === 1 && <><SectionTitle>CHECK ELIGIBILITY</SectionTitle><Text style={styles.sub}>{course?.eligibility || 'Your academic profile is checked against the published course requirements.'}</Text><Pressable style={styles.action} onPress={checkEligibility} disabled={busy}><Text style={styles.actionText}>{eligibility.isPending ? 'Checking…' : 'Check eligibility'}</Text></Pressable>{eligibility.data && <LuminaBadge label={eligibility.data.eligible ? 'Eligible' : 'Requirements need review'} tone={eligibility.data.eligible ? 'success' : 'danger'}/>}</>}
    {step === 2 && <><SectionTitle>YOUR DETAILS</SectionTitle><TextInput style={styles.input} keyboardType="decimal-pad" placeholder="Class 10 percentage" value={tenth} onChangeText={setTenth}/><TextInput style={styles.input} keyboardType="decimal-pad" placeholder="Class 12 percentage" value={twelfth} onChangeText={setTwelfth}/><Text style={styles.sub}>These details are saved as a draft. Update your full academic profile from Profile.</Text></>}
    {step === 3 && <><SectionTitle>APPLICATION FEE</SectionTitle><Text style={styles.sub}>₹{collegeFee.toLocaleString('en-IN')} college fee + ₹{PLATFORM_FEE.toLocaleString('en-IN')} AARVETHU platform fee = <Text style={styles.em}>₹{appFee.toLocaleString('en-IN')}</Text></Text><Text style={styles.sub}>The internal mock gateway takes 900ms and records a fake MOCK_TXN id; no money is collected.</Text>{termsDoc?.version || refundDoc?.version ? <Text style={styles.consent}>Terms v{termsDoc?.version || '—'} · Refund policy v{refundDoc?.version || '—'} (versions recorded at submit)</Text> : <Text style={styles.consent}>Terms and refund-policy versions will be recorded at submit.</Text>}<View style={styles.toggle}><Text style={styles.choiceText}>My details are accurate</Text><Switch value={accuracy} onValueChange={setAccuracy}/></View><View style={styles.toggle}><Text style={styles.choiceText}>I consent to the fee step</Text><Switch value={paymentConsent} onValueChange={setPaymentConsent}/></View></>}
    {step === 4 && <><LuminaBadge label="Mock payment complete" tone="success"/><Text style={styles.sub}>Your application was submitted and the sandbox payment is recorded. Finish to view its timeline.</Text></>}
    <View style={styles.buttons}>{step > 0 && step < 4 && <Pressable style={styles.secondary} onPress={() => setStep(step - 1)}><Text style={styles.secondaryText}>Back</Text></Pressable>}<Pressable style={[styles.action, busy && styles.disabled]} disabled={busy} onPress={next}><Text style={styles.actionText}>{busy ? 'Please wait…' : step === 3 ? 'Submit & pay mock fee' : step === 4 ? 'View applications' : 'Save & continue'}</Text></Pressable></View>
  </LuminaCard></LuminaScreen>;
}

const styles = StyleSheet.create({title: {fontSize: 24, fontWeight: '600', color: T.ink}, sub: {fontSize: 14, color: T.body, lineHeight: 21, marginTop: 8}, em: {fontWeight: '700', color: T.ink}, consent: {fontSize: 11, color: T.muted, marginTop: 10}, progress: {height: 8, borderRadius: 8, backgroundColor: T.border, overflow: 'hidden', marginVertical: 20}, fill: {height: '100%', backgroundColor: T.growth}, choice: {padding: 16, borderWidth: 1, borderColor: T.border, borderRadius: 16, marginVertical: 6}, selected: {borderColor: T.trust, backgroundColor: 'rgba(0,82,204,0.08)'}, choiceText: {color: T.ink, fontWeight: '600'}, input: {borderWidth: 1, borderColor: T.border, borderRadius: 14, height: 48, paddingHorizontal: 12, marginTop: 12, color: T.ink}, toggle: {minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12}, buttons: {flexDirection: 'row', gap: 12, marginTop: 20}, action: {backgroundColor: T.action, borderRadius: 14, minHeight: 44, paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center', marginTop: 14, flexGrow: 1}, actionText: {color: T.surface, fontWeight: '700'}, secondary: {borderRadius: 14, minHeight: 44, paddingHorizontal: 18, borderWidth: 1, borderColor: T.border, justifyContent: 'center', marginTop: 14}, secondaryText: {color: T.trust, fontWeight: '700'}, disabled: {opacity: 0.6}});