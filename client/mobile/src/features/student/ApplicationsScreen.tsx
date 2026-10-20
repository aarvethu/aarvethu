/** Tracker: client/web/src/features/student/{applications,application-card}.tsx. */
import React, {useEffect, useRef, useState} from 'react';
import {Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {APP_TABS, STATUS_GROUP} from '@mobile/lib/admissions-constants';
import {useApplicationAction, useApplications, usePayApplication, usePayments, useTimeline} from './hooks';

type Tab = 'all' | 'progress' | 'offers' | 'withdrawn';
type SortKey = 'latest' | 'oldest' | 'az';
const tabIds = APP_TABS.map(tab => tab.id);
function groupOf(status: string): string {return STATUS_GROUP[status] || 'all';}
function Action({label, onPress, tone = 'trust'}: {label: string; onPress: () => void; tone?: 'trust' | 'action'}) {
  return <Pressable style={[styles.action, tone === 'action' && styles.actionOrange]} onPress={onPress}><Text style={styles.actionText}>{label}</Text></Pressable>;
}
function ApplicationCard({application, focused, autoPay}: {application: any; focused: boolean; autoPay: boolean}) {
  const [timelineOpen, setTimelineOpen] = useState(false);
  const paidRef = useRef(false);
  const {data: timeline} = useTimeline(timelineOpen ? application.id : '');
  const {data: payments, isPending: paymentsPending} = usePayments(application.id);
  const action = useApplicationAction();
  const pay = usePayApplication();
  const paidFee = payments?.payments?.some((item: any) => item.type === 'application_fee' && item.status === 'paid');
  // ?pay=1 auto-pay (web parity): once the fee ledger is loaded and the fee is
  // still unpaid on a submitted application, run the mock-gateway payment once.
  useEffect(() => {
    if (!autoPay || paidRef.current || paymentsPending) {return;}
    paidRef.current = true;
    if (!paidFee && application.status === 'submitted') {void payFee();}
  }, [autoPay, paymentsPending, paidFee, application.status]); // eslint-disable-line react-hooks/exhaustive-deps
  function run(actionName: 'accept-offer' | 'withdraw' | 'cancel-admission') {
    Alert.alert('Confirm action', `Continue with ${actionName.replaceAll('-', ' ')}?`, [{text: 'Back'}, {text: 'Continue', onPress: () => action.mutate({id: application.id, action: actionName})}]);
  }
  async function payFee() {
    try {
      const result: any = await pay.mutateAsync({application_id: application.id, type: 'application_fee', method: 'UPI', outcome: 'success', consent: true});
      Alert.alert('Mock payment', result.status === 'paid' ? `Recorded ${result.txn_id}. No money was collected.` : 'Payment did not complete.');
    } catch (error) {Alert.alert('Payment', error instanceof Error ? error.message : 'Could not pay.');}
  }
  return <LuminaCard style={focused ? styles.focused : undefined}><Text style={styles.title}>{application.college_name || 'College application'}</Text><Text style={styles.meta}>{application.course_name || application.course_id} · {application.app_number}</Text><LuminaBadge label={(application.status || '').replaceAll('_', ' ')} tone={application.status === 'rejected' ? 'danger' : application.status === 'offer' ? 'success' : 'neutral'}/><Text style={styles.meta}>Submitted {String(application.created_at || '').slice(0, 10)}</Text>
    <View style={styles.actions}><Action label={timelineOpen ? 'Hide timeline' : 'Timeline'} onPress={() => setTimelineOpen(!timelineOpen)}/>{!paidFee && application.status === 'submitted' && <Action label="Pay mock fee" tone="action" onPress={() => {void payFee();}}/ >}{application.status === 'offer' && !application.offer_accepted_at && <Action label="Accept offer" onPress={() => run('accept-offer')}/ >}{!['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(application.status) && <Action label="Withdraw" onPress={() => run('withdraw')}/ >}{application.status === 'offer' && !!application.offer_accepted_at && <Action label="Pay mock admission fee" tone="action" onPress={() => {void pay.mutateAsync({application_id: application.id, type: 'admission_fee', method: 'UPI', outcome: 'success', consent: true});}}/>}{application.status === 'confirmed' && <Action label="Cancel admission" onPress={() => run('cancel-admission')}/>}</View>
    {application.status === 'correction_required' && <Text style={styles.meta}>The college requested corrections. Contact the college to respond; they will re-review your application.</Text>}{timelineOpen && <View style={styles.timeline}>{timeline?.timeline?.length ? timeline.timeline.map((entry: any) => <View key={entry.id} style={styles.event}><Text style={styles.eventTitle}>{entry.status.replaceAll('_', ' ')}</Text><Text style={styles.meta}>{entry.note || String(entry.created_at).slice(0, 10)}</Text></View>) : <Text style={styles.meta}>No timeline events yet.</Text>}</View>}
  </LuminaCard>;
}
export function ApplicationsScreen({route}: any) {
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
  return <SafeAreaView edges={[]} style={styles.screen}><View style={styles.header}><SectionTitle>APPLICATIONS</SectionTitle><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>{APP_TABS.map(item => <Pressable key={item.id} style={[styles.tab, tab === item.id && styles.activeTab]} onPress={() => setTab(item.id as Tab)}><Text style={[styles.tabText, tab === item.id && styles.activeTabText]}>{item.label}{item.id !== 'all' ? ` (${counts[item.id] || 0})` : ''}</Text></Pressable>)}</ScrollView><TextInput placeholder="Search applications" value={query} onChangeText={setQuery} style={styles.search}/><View style={styles.sortRow}><Pressable onPress={() => setSortKey('latest')}><Text style={[styles.sort, sortKey === 'latest' && styles.sortActive]}>Latest</Text></Pressable><Pressable onPress={() => setSortKey('oldest')}><Text style={[styles.sort, sortKey === 'oldest' && styles.sortActive]}>Oldest</Text></Pressable><Pressable onPress={() => setSortKey('az')}><Text style={[styles.sort, sortKey === 'az' && styles.sortActive]}>College A–Z</Text></Pressable></View></View><FlatList ref={listRef} data={applications} keyExtractor={item => item.id} contentContainerStyle={styles.list} onScrollToIndexFailed={() => undefined} renderItem={({item}) => <ApplicationCard application={item} focused={focus === item.id} autoPay={autoPay && focus === item.id}/>} ListEmptyComponent={<LuminaEmpty title="No matching applications" body="Change the tab or search to see more."/>}/></SafeAreaView>;
}
const styles = StyleSheet.create({screen: {flex: 1, backgroundColor: L.background}, header: {padding: 16, gap: 10}, tabs: {gap: 8}, tab: {paddingHorizontal: 14, height: 40, borderRadius: 20, borderWidth: 1, borderColor: L.border, justifyContent: 'center'}, activeTab: {borderColor: T.trust, backgroundColor: 'rgba(0,82,204,0.08)'}, tabText: {color: L.mutedForeground, fontSize: 13, fontWeight: '600'}, activeTabText: {color: T.trust}, search: {height: 48, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: L.border, backgroundColor: L.card, color: L.foreground}, sortRow: {flexDirection: 'row', gap: 14, paddingVertical: 2}, sort: {color: L.mutedForeground, fontWeight: '600', fontSize: 12}, sortActive: {color: T.trust, fontWeight: '800'}, list: {paddingHorizontal: 16, paddingBottom: 30, gap: 14}, title: {fontSize: 20, color: L.foreground, fontWeight: '600'}, meta: {fontSize: 13, color: L.mutedForeground, marginVertical: 5}, actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10}, action: {minHeight: 44, paddingHorizontal: 12, borderRadius: 14, backgroundColor: T.trust, alignItems: 'center', justifyContent: 'center'}, actionOrange: {backgroundColor: T.action}, actionText: {color: T.surface, fontSize: 12, fontWeight: '700'}, timeline: {marginTop: 12, borderTopWidth: 1, borderTopColor: L.border}, event: {paddingVertical: 8}, eventTitle: {textTransform: 'capitalize', fontWeight: '700', color: L.foreground}, focused: {borderWidth: 2, borderColor: T.trust}});