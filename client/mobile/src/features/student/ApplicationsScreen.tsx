/** Tracker: client/web/src/features/student/{applications,application-card}.tsx. */
import React, {useEffect, useRef, useState} from 'react';
import {Alert, FlatList, LayoutAnimation, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useQuery} from '@tanstack/react-query';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, SectionTitle} from '@mobile/components/ui/Lumina';
import {SpringPressable} from '@mobile/components/ui/motion';
import {L, T} from '@mobile/components/ui/tokens';
import {APP_TABS, MAX_COLLEGE_APPLICATION_FEE, STATUS_GROUP, fmtMoney} from '@mobile/lib/admissions-constants';
import {request} from '@mobile/lib/request';
import {useAuth} from '@mobile/lib/auth';
import {useApplicationAction, useApplications, useChats, useCollegeDetail, useLegalDoc, useOpenChat, usePayApplication, usePayments, useRefunds, useTimeline} from './hooks';

type Tab = 'all' | 'progress' | 'offers' | 'withdrawn';
type SortKey = 'latest' | 'oldest' | 'az';
const tabIds = APP_TABS.map(tab => tab.id);
function groupOf(status: string): string {return STATUS_GROUP[status] || 'all';}
function Action({label, onPress, tone = 'trust', disabled = false}: {label: string; onPress: () => void; tone?: 'trust' | 'action' | 'danger'; disabled?: boolean}) {
  return <SpringPressable label={label} onPress={onPress} disabled={disabled} style={[styles.action, tone === 'action' && styles.actionOrange, tone === 'danger' && styles.actionDanger, disabled && styles.actionDisabled]} textStyle={styles.actionText}/>;
}
// Sort / tab changes re-order the list with the shared UIKit/Material spring
// layout animation (Phase 4). Android needs the transition configured upfront.
export function animateListChange() {
  if (Platform.OS === 'android') {LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut, () => undefined, () => undefined);}
  else {LayoutAnimation.configureNext({duration: 260, update: {type: 'spring', springDamping: 0.8}, delete: {type: 'easeInEaseOut', property: 'opacity'}});}
}
// Receipt / admission-letter text — content-identical to web application-card.tsx
// receiptLines/admissionLetterLines, exported through the native Share sheet
// (intentional transport divergence: no jsPDF dependency, AGENTS §3.12).
function receiptLines(user: {name?: string}, app: any, p: any, college: any): string[] {
  const appNumber = app.app_number || '';
  return [
    'Demo / Sandbox — not a real financial document',
    '',
    `Transaction ID: ${p.txn_id}`,
    `Date: ${String(p.created_at).slice(0, 10)}`,
    `Student: ${user.name || ''}`,
    `College: ${app.college_name}`,
    `Course: ${app.course_name}`,
    `Payment type: ${p.type}`,
    `Method: ${p.method || '—'}`,
    `Amount paid: ${fmtMoney(Number(p.amount) || 0)}`,
    ...(p.type === 'application_fee' && app.application_fee_amount
      ? [
          `  College fee: ${fmtMoney(Number(app.application_fee_college) || 0)}`,
          `  AARVETHU platform fee: ${fmtMoney(Number(app.application_fee_platform) || 0)}`,
        ]
      : []),
    `Status: ${String(p.status).toUpperCase()}`,
    '',
    'Payment Sandbox — No Real Money.',
    '',
    `College: ${college?.name || ''}`,
    `Application: ${appNumber}`,
  ];
}
function admissionLetterLines(user: {name?: string; id?: string}, app: any, college: any): string[] {
  return [
    'Demo / Sandbox — not an official admission document',
    '',
    `Student: ${user.name || ''} (${user.id || '—'})`,
    `College: ${app.college_name} (${college?.college_code || '—'})`,
    `Course: ${app.course_name}`,
    `Application: ${app.app_number}`,
    `Admission Number: ${app.admission_number || '—'}`,
    `Admission confirmed: ${app.offer_accepted_at ? String(app.offer_accepted_at).slice(0, 10) : '—'}`,
    '',
    'This letter confirms your seat is reserved pending any final college formalities.',
    '',
    'AARVETHU Sandbox Admission Letter.',
  ];
}

function ApplicationCard({application, focused, autoPay, navigation}: {application: any; focused: boolean; autoPay: boolean; navigation: any}) {
  const {user} = useAuth();
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState<null | {type: 'application_fee' | 'admission_fee'; amount: number}>(null);
  const [cAccuracy, setCAccuracy] = useState(false);
  const [cFee, setCFee] = useState(false);
  const [busy, setBusy] = useState(false);
  const armedRef = useRef(false);
  const {data: college} = useCollegeDetail(application.college_id);
  const {data: timeline} = useTimeline(timelineOpen || application.status === 'correction_required' ? application.id : '');
  const {data: payments} = usePayments(application.id);
  const {data: refunds} = useRefunds();
  const {data: chats} = useChats();
  const {data: termsDoc} = useLegalDoc('terms');
  const {data: refundDoc} = useLegalDoc('refund_policy');
  const action = useApplicationAction();
  const pay = usePayApplication();
  const openChat = useOpenChat();
  const paidFee = payments?.payments?.some((item: any) => item.type === 'application_fee' && item.status === 'paid');
  const admissionPaid = payments?.payments?.some((item: any) => item.type === 'admission_fee' && item.status === 'paid');
  // Listed admission fee (user-directed 2026-09-28): the college's published fee
  // is charged 100% to the college. A missing fee blocks the pay CTA. The detail
  // body is the wrapped `{college}` payload (hooks.useCollegeDetail), so the fees
  // live at `college.college.admission` — same nesting web unwraps server-side.
  const admissionFee = Math.max(0, Math.round(Number(college?.college?.admission?.admission_fee) || 0));
  const admissionFeeSet = admissionFee > 0;
  const collegeAppFee = Math.max(0, Math.min(MAX_COLLEGE_APPLICATION_FEE, Math.round(Number(college?.college?.admission?.application_fee) || 0)));
  const applicationFee = college && application.course_id ? collegeAppFee + 250 : 0;
  const myRefunds = (refunds?.refund_requests || []).filter((item: any) => item.application_id === application.id);
  const chat = (chats?.chats || []).find((item: any) => item.college_id === application.college_id);
  // Cancel-admission window eligibility (web application-card.tsx:104 probe).
  const {data: cancelEligibility} = useQuery({queryKey: ['cancel-eligibility', application.id], queryFn: () => request<{eligible: boolean; reason?: string; cancellation_days?: number}>(`/applications/${application.id}/cancel-admission`), enabled: application.status === 'confirmed'});
  const latestCorrection = [...(timeline?.timeline || [])].reverse().find((entry: any) => entry.status === 'correction_required');
  // ?pay=1 auto-pay (web parity): once the fee ledger is loaded and the fee is
  // still unpaid on a submitted application, open the consent panel — never fire
  // the payment silently. The student still consents explicitly.
  useEffect(() => {
    if (!autoPay || armedRef.current || payments === undefined) {return;}
    armedRef.current = true;
    if (!paidFee && application.status === 'submitted' && applicationFee > 0) {setConsentOpen({type: 'application_fee', amount: applicationFee});}
  }, [autoPay, payments, paidFee, application.status, applicationFee]); // eslint-disable-line react-hooks/exhaustive-deps
  function run(actionName: 'accept-offer' | 'withdraw' | 'cancel-admission') {
    Alert.alert('Confirm action', `Continue with ${actionName.replaceAll('-', ' ')}?${actionName === 'cancel-admission' && cancelEligibility?.cancellation_days ? ` (${cancelEligibility.cancellation_days}-day window from payment date)` : ''}`, [{text: 'Back'}, {text: 'Continue', onPress: () => action.mutate({id: application.id, action: actionName})}]);
  }
  async function payNow() {
    if (!consentOpen) {return;}
    if (!cAccuracy || !cFee) {Alert.alert('Payment', 'Confirm both consent boxes to continue the sandbox payment.'); return;}
    setBusy(true);
    try {
      const result: any = await pay.mutateAsync({application_id: application.id, type: consentOpen.type, method: 'UPI', outcome: 'success', consent: true});
      setConsentOpen(null); setCAccuracy(false); setCFee(false);
      Alert.alert('Mock payment', result.status === 'paid' ? `Recorded ${result.txn_id}. No money was collected.` : 'Payment did not complete.');
    } catch (error) {Alert.alert('Payment', error instanceof Error ? error.message : 'Could not pay.');}
    finally {setBusy(false);}
  }
  async function shareReceipt(p: any) {
    try {await Share.share({message: receiptLines(user || {}, application, p, college?.college).join('\n')});} catch {/* Share dismissal is not an error. */}
  }
  async function shareAdmissionLetter() {
    try {await Share.share({message: admissionLetterLines(user || {}, application, college?.college).join('\n')});} catch {/* Share dismissal is not an error. */}
  }
  async function contactCollege() {
    if (chat) {navigation.navigate('Chat', {id: chat.id, title: application.college_name}); return;}
    try {const created: any = await openChat.mutateAsync({collegeId: application.college_id, text: 'Hello — I have a question about my application.'}); navigation.navigate('Chat', {id: created.chat_id, title: application.college_name});}
    catch (error) {Alert.alert('Chat', error instanceof Error ? error.message : 'Could not start a chat.');}
  }
  return <LuminaCard style={focused ? styles.focused : undefined}>
    <Text style={styles.title}>{application.college_name || 'College application'}</Text><Text style={styles.meta}>{application.course_name || application.course_id} · {application.app_number}</Text><LuminaBadge label={(application.status || '').replaceAll('_', ' ')} tone={application.status === 'rejected' ? 'danger' : application.status === 'offer' ? 'success' : 'neutral'}/><Text style={styles.meta}>Submitted {String(application.created_at || '').slice(0, 10)}</Text>
    <View style={styles.actions}>
      <Action label={timelineOpen ? 'Hide timeline' : 'Timeline'} onPress={() => setTimelineOpen(!timelineOpen)}/>
      {!['withdrawn', 'rejected', 'offer_unavailable', 'confirmed'].includes(application.status) && <Action label="Contact College" onPress={() => {void contactCollege();}}/>}
      {!paidFee && application.status === 'submitted' && applicationFee > 0 && <Action label={`Pay mock fee · ${fmtMoney(applicationFee)}`} tone="action" onPress={() => {setConsentOpen({type: 'application_fee', amount: applicationFee}); setCAccuracy(false); setCFee(false);}}/>}
      {!paidFee && application.status === 'submitted' && applicationFee === 0 && <Action label="Application fee not published by college yet." disabled onPress={() => undefined}/>}
      {application.status === 'offer' && !application.offer_accepted_at && <Action label="Accept offer" onPress={() => run('accept-offer')}/>}
      {application.status === 'offer' && !!application.offer_accepted_at && (admissionFeeSet ? <Action label={`Pay mock admission fee · ${fmtMoney(admissionFee)}`} tone="action" onPress={() => {setConsentOpen({type: 'admission_fee', amount: admissionFee}); setCAccuracy(false); setCFee(false);}}/> : <Action label="Admission fee not published by college yet." disabled onPress={() => undefined}/>)}
      {!['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(application.status) && <Action label="Withdraw" onPress={() => run('withdraw')}/>}
      {application.status === 'confirmed' && cancelEligibility?.eligible && <Action label="Request admission cancellation" onPress={() => run('cancel-admission')}/>}
    </View>
    {application.status === 'correction_required' && <View style={styles.correction}><Text style={styles.correctionTitle}>The college has requested changes.</Text>{latestCorrection?.note ? <Text style={styles.meta}>{latestCorrection.note}</Text> : null}<Text style={styles.meta}>Use Contact College to respond — the college will re-review your application.</Text></View>}
    {consentOpen && <View style={styles.consentBox}>
      <Text style={styles.consentTitle}>Confirm sandbox payment</Text>
      <Text style={styles.meta}>Amount due: {fmtMoney(consentOpen.amount)} — internal mock gateway, no money is collected (fake MOCK_TXN id).</Text>
      {termsDoc?.version || refundDoc?.version ? <Text style={styles.consentMeta}>Terms v{termsDoc?.version || '—'} · Refund policy v{refundDoc?.version || '—'} (versions recorded at the same submit)</Text> : <Text style={styles.consentMeta}>Terms and refund-policy versions are recorded at submit.</Text>}
      <View style={styles.toggle}><Text style={styles.consentLabel}>My details are accurate</Text><Switch value={cAccuracy} onValueChange={setCAccuracy} trackColor={{true: T.trust}}/></View>
      <View style={styles.toggle}><Text style={styles.consentLabel}>I consent to the fee step</Text><Switch value={cFee} onValueChange={setCFee} trackColor={{true: T.trust}}/></View>
      <View style={styles.actions}><Action label="Cancel" onPress={() => setConsentOpen(null)}/><Action label={busy ? 'Processing…' : 'Confirm & pay'} tone="action" disabled={busy || !cAccuracy || !cFee} onPress={() => {void payNow();}}/></View>
    </View>}
    {admissionPaid && <View style={styles.actions}><Action label="Share admission letter" onPress={() => {void shareAdmissionLetter();}}/><Action label="Share receipt" onPress={() => {const p = payments?.payments?.find((item: any) => item.type === 'admission_fee' && item.status === 'paid'); if (p) {void shareReceipt(p);}}}/></View>}
    {myRefunds.length ? <View style={styles.refunds}>{myRefunds.map((item: any) => <LuminaBadge key={item.id} label={`${item.type === 'admission_fee' ? 'Admission cancellation' : 'Refund'}${item.refund_percent ? ` (${item.refund_percent}%)` : ''} — ${item.status}`} tone={item.status === 'approved' ? 'success' : item.status === 'rejected' ? 'danger' : 'neutral'}/>)}</View> : null}
    {timelineOpen && <View style={styles.timeline}>{timeline?.timeline?.length ? timeline.timeline.map((entry: any) => <View key={entry.id} style={styles.event}><Text style={styles.eventTitle}>{entry.status.replaceAll('_', ' ')}</Text><Text style={styles.meta}>{entry.note || String(entry.created_at).slice(0, 10)}</Text></View>) : <Text style={styles.meta}>No timeline events yet.</Text>}
      {payments?.payments?.length ? <><Text style={styles.consentMeta}>Payments</Text>{payments.payments.map((p: any) => <View key={p.id} style={styles.event}><Text style={styles.eventTitle}>{p.type === 'application_fee' ? 'Application fee' : 'Admission fee'} · {fmtMoney(Number(p.amount) || 0)} · {p.txn_id} · {p.status}</Text><Action label="Share receipt" onPress={() => {void shareReceipt(p);}}/></View>)}</> : null}
    </View>}
  </LuminaCard>;
}
export function ApplicationsScreen({route, navigation}: any) {
  const {data, isLoading, error} = useApplications();
  const listRef = useRef<FlatList<any>>(null);
  const [tab, setTab] = useState<Tab>(tabIds.includes(route?.params?.tab) ? route.params.tab : 'all');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('latest');
  const apps = data?.applications || [];
  const counts: Record<string, number> = {};
  for (const item of apps) {const group = groupOf(item.status); if (group !== 'all') {counts[group] = (counts[group] || 0) + 1;}}
  const focus = route?.params?.focus as string | undefined;
  const autoPay = route?.params?.pay === '1';
  const applications = [...apps].filter((item: any) => (tab === 'all' ? true : groupOf(item.status) === tab) && `${item.app_number} ${item.college_name || ''} ${item.course_name || ''}`.toLowerCase().includes(query.toLowerCase())).sort((a: any, b: any) => sortKey === 'az' ? String(a.college_name || '').localeCompare(String(b.college_name || '')) : sortKey === 'oldest' ? String(a.created_at).localeCompare(String(b.created_at)) : String(b.created_at).localeCompare(String(a.created_at)));
  // Scroll-to + highlight the ?focus= application once the filtered list is ready.
  useEffect(() => {if (focus && applications.length) {const index = applications.findIndex((item: any) => item.id === focus); if (index >= 0) {const timer = setTimeout(() => listRef.current?.scrollToIndex({index, animated: true, viewPosition: 0.4}), 250); return () => clearTimeout(timer);}}}, [focus, applications]);
  if (isLoading) {return <LuminaLoading/>;}
  if (error) {return <LuminaEmpty title="Applications unavailable" body={error instanceof Error ? error.message : 'Try again.'}/>;}
  return <SafeAreaView edges={[]} style={styles.screen}><View style={styles.header}><SectionTitle>APPLICATIONS</SectionTitle><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>{APP_TABS.map(item => <SpringPressable key={item.id} style={[styles.tab, tab === item.id && styles.activeTab]} onPress={() => {animateListChange(); setTab(item.id as Tab);}} textStyle={[styles.tabText, tab === item.id && styles.activeTabText]} label={`${item.label}${item.id !== 'all' ? ` (${counts[item.id] || 0})` : ''}`}/>)}</ScrollView><TextInput placeholder="Search applications" value={query} onChangeText={setQuery} style={styles.search}/><View style={styles.sortRow}><Pressable onPress={() => {animateListChange(); setSortKey('latest');}}><Text style={[styles.sort, sortKey === 'latest' && styles.sortActive]}>Latest</Text></Pressable><Pressable onPress={() => {animateListChange(); setSortKey('oldest');}}><Text style={[styles.sort, sortKey === 'oldest' && styles.sortActive]}>Oldest</Text></Pressable><Pressable onPress={() => {animateListChange(); setSortKey('az');}}><Text style={[styles.sort, sortKey === 'az' && styles.sortActive]}>College A–Z</Text></Pressable></View></View><FlatList ref={listRef} data={applications} keyExtractor={item => item.id} contentContainerStyle={styles.list} onScrollToIndexFailed={() => undefined} renderItem={({item}) => <ApplicationCard application={item} focused={focus === item.id} autoPay={autoPay && focus === item.id} navigation={navigation}/>} ListEmptyComponent={<LuminaEmpty title="No matching applications" body="Change the tab or search to see more."/>}/></SafeAreaView>;
}
const styles = StyleSheet.create({screen: {flex: 1, backgroundColor: L.background}, header: {padding: 16, gap: 10}, tabs: {gap: 8}, tab: {paddingHorizontal: 14, height: 40, borderRadius: 20, borderWidth: 1, borderColor: L.border, justifyContent: 'center'}, activeTab: {borderColor: T.trust, backgroundColor: 'rgba(0,82,204,0.08)'}, tabText: {color: L.mutedForeground, fontSize: 13, fontWeight: '600'}, activeTabText: {color: T.trust}, search: {height: 48, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: L.border, backgroundColor: L.card, color: L.foreground}, sortRow: {flexDirection: 'row', gap: 14, paddingVertical: 2}, sort: {color: L.mutedForeground, fontWeight: '600', fontSize: 12}, sortActive: {color: T.trust, fontWeight: '800'}, list: {paddingHorizontal: 16, paddingBottom: 30, gap: 14}, title: {fontSize: 20, color: L.foreground, fontWeight: '600'}, meta: {fontSize: 13, color: L.mutedForeground, marginVertical: 5}, actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10}, action: {minHeight: 44, paddingHorizontal: 12, borderRadius: 14, backgroundColor: T.trust, alignItems: 'center', justifyContent: 'center'}, actionOrange: {backgroundColor: T.action}, actionDanger: {backgroundColor: 'rgba(220,38,38,0.9)'}, actionDisabled: {opacity: 0.45}, actionText: {color: 'rgba(245,246,248,1)', fontSize: 12, fontWeight: '700'}, correction: {marginTop: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(217,119,6,0.4)', backgroundColor: 'rgba(217,119,6,0.08)', padding: 12}, correctionTitle: {fontSize: 13, fontWeight: '700', color: 'rgba(180,83,9,1)'}, consentBox: {marginTop: 12, borderTopWidth: 1, borderTopColor: L.border, paddingTop: 12}, consentTitle: {fontSize: 15, fontWeight: '700', color: L.foreground}, consentMeta: {fontSize: 11, color: L.mutedForeground, marginVertical: 5}, toggle: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 46}, consentLabel: {flex: 1, fontSize: 14, color: L.foreground, fontWeight: '600'}, refunds: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10}, timeline: {marginTop: 12, borderTopWidth: 1, borderTopColor: L.border}, event: {paddingVertical: 8}, eventTitle: {textTransform: 'capitalize', fontWeight: '700', color: L.foreground}, focused: {borderWidth: 2, borderColor: T.trust}});