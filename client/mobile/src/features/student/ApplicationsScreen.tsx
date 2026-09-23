/** Tracker: client/web/src/features/student/{applications,application-card}.tsx. */
import React, {useState} from 'react';
import {Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {useApplicationAction, useApplications, usePayApplication, usePayments, useTimeline} from './hooks';

type Tab = 'all' | 'active' | 'offers' | 'completed';
const tabs: Tab[] = ['all', 'active', 'offers', 'completed'];
function visible(status: string, tab: Tab) {
  if (tab === 'all') {return true;}
  if (tab === 'active') {return ['submitted', 'under_review', 'correction_required'].includes(status);}
  if (tab === 'offers') {return status === 'offer' || status === 'shortlisted';}
  return ['confirmed', 'withdrawn', 'offer_unavailable', 'rejected'].includes(status);
}
function Action({label, onPress, tone = 'trust'}: {label: string; onPress: () => void; tone?: 'trust' | 'action'}) {
  return <Pressable style={[styles.action, tone === 'action' && styles.actionOrange]} onPress={onPress}><Text style={styles.actionText}>{label}</Text></Pressable>;
}
function ApplicationCard({application}: {application: any}) {
  const [timelineOpen, setTimelineOpen] = useState(false);
  const {data: timeline} = useTimeline(timelineOpen ? application.id : '');
  const {data: payments} = usePayments(application.id);
  const action = useApplicationAction();
  const pay = usePayApplication();
  const paidFee = payments?.payments?.some((item: any) => item.type === 'application_fee' && item.status === 'paid');
  function run(actionName: 'accept-offer' | 'withdraw' | 'cancel-admission') {
    Alert.alert('Confirm action', `Continue with ${actionName.replaceAll('-', ' ')}?`, [{text: 'Back'}, {text: 'Continue', onPress: () => action.mutate({id: application.id, action: actionName})}]);
  }
  async function payFee() {
    try {
      const result: any = await pay.mutateAsync({application_id: application.id, type: 'application_fee', method: 'UPI', outcome: 'success', consent: true});
      Alert.alert('Mock payment', result.status === 'paid' ? `Recorded ${result.txn_id}. No money was collected.` : 'Payment did not complete.');
    } catch (error) {Alert.alert('Payment', error instanceof Error ? error.message : 'Could not pay.');}
  }
  return <LuminaCard><Text style={styles.title}>{application.college_name || 'College application'}</Text><Text style={styles.meta}>{application.course_name || application.course_id} · {application.app_number}</Text><LuminaBadge label={application.status.replaceAll('_', ' ')} tone={application.status === 'rejected' ? 'danger' : application.status === 'offer' ? 'success' : 'neutral'}/><Text style={styles.meta}>Submitted {String(application.created_at || '').slice(0, 10)}</Text>
    <View style={styles.actions}><Action label={timelineOpen ? 'Hide timeline' : 'Timeline'} onPress={() => setTimelineOpen(!timelineOpen)}/>{!paidFee && application.status === 'submitted' && <Action label="Pay mock fee" tone="action" onPress={() => {void payFee();}}/>}{application.status === 'offer' && !application.offer_accepted_at && <Action label="Accept offer" onPress={() => run('accept-offer')}/ >}{!['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(application.status) && <Action label="Withdraw" onPress={() => run('withdraw')}/ >}{application.status === 'offer' && !!application.offer_accepted_at && <Action label="Pay mock admission fee" tone="action" onPress={() => {void pay.mutateAsync({application_id: application.id, type: 'admission_fee', method: 'UPI', outcome: 'success', consent: true});}}/>}{application.status === 'confirmed' && <Action label="Cancel admission" onPress={() => run('cancel-admission')}/>}</View>
    {application.status === 'correction_required' && <Text style={styles.meta}>The college requested corrections. Contact the college to respond; they will re-review your application.</Text>}{timelineOpen && <View style={styles.timeline}>{timeline?.timeline?.length ? timeline.timeline.map((entry: any) => <View key={entry.id} style={styles.event}><Text style={styles.eventTitle}>{entry.status.replaceAll('_', ' ')}</Text><Text style={styles.meta}>{entry.note || String(entry.created_at).slice(0, 10)}</Text></View>) : <Text style={styles.meta}>No timeline events yet.</Text>}</View>}
  </LuminaCard>;
}
export function ApplicationsScreen({route}: any) {
  const {data, isLoading, error} = useApplications();
  const [tab, setTab] = useState<Tab>(tabs.includes(route?.params?.tab) ? route.params.tab : 'all');
  const [query, setQuery] = useState('');
  const [newest, setNewest] = useState(true);
  const applications = [...(data?.applications || [])].filter((item: any) => visible(item.status, tab) && `${item.app_number} ${item.college_name || ''} ${item.course_name || ''}`.toLowerCase().includes(query.toLowerCase())).sort((a: any, b: any) => newest ? String(b.created_at).localeCompare(String(a.created_at)) : String(a.created_at).localeCompare(String(b.created_at)));
  if (isLoading) {return <LuminaLoading/>;}
  if (error) {return <LuminaEmpty title="Applications unavailable" body={error instanceof Error ? error.message : 'Try again.'}/>;}
  return <SafeAreaView edges={[]} style={styles.screen}><View style={styles.header}><SectionTitle>APPLICATIONS</SectionTitle><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>{tabs.map(item => <Pressable key={item} style={[styles.tab, tab === item && styles.activeTab]} onPress={() => setTab(item)}><Text style={[styles.tabText, tab === item && styles.activeTabText]}>{item[0].toUpperCase() + item.slice(1)}</Text></Pressable>)}</ScrollView><TextInput placeholder="Search applications" value={query} onChangeText={setQuery} style={styles.search}/><Pressable onPress={() => setNewest(!newest)}><Text style={styles.sort}>{newest ? 'Newest first ↓' : 'Oldest first ↑'}</Text></Pressable></View><FlatList data={applications} keyExtractor={item => item.id} contentContainerStyle={styles.list} renderItem={({item}) => <ApplicationCard application={item}/>} ListEmptyComponent={<LuminaEmpty title="No matching applications" body="Change the tab or search to see more."/>}/></SafeAreaView>;
}
const styles = StyleSheet.create({screen: {flex: 1, backgroundColor: L.background}, header: {padding: 16, gap: 10}, tabs: {gap: 8}, tab: {paddingHorizontal: 14, height: 40, borderRadius: 20, borderWidth: 1, borderColor: L.border, justifyContent: 'center'}, activeTab: {borderColor: T.trust, backgroundColor: 'rgba(0,82,204,0.08)'}, tabText: {color: L.mutedForeground, fontSize: 13, fontWeight: '600'}, activeTabText: {color: T.trust}, search: {height: 48, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: L.border, backgroundColor: L.card, color: L.foreground}, sort: {color: T.trust, fontWeight: '700', fontSize: 12}, list: {paddingHorizontal: 16, paddingBottom: 30, gap: 14}, title: {fontSize: 20, color: L.foreground, fontWeight: '600'}, meta: {fontSize: 13, color: L.mutedForeground, marginVertical: 5}, actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10}, action: {minHeight: 44, paddingHorizontal: 12, borderRadius: 14, backgroundColor: T.trust, alignItems: 'center', justifyContent: 'center'}, actionOrange: {backgroundColor: T.action}, actionText: {color: T.surface, fontSize: 12, fontWeight: '700'}, timeline: {marginTop: 12, borderTopWidth: 1, borderTopColor: L.border}, event: {paddingVertical: 8}, eventTitle: {textTransform: 'capitalize', fontWeight: '700', color: L.foreground}});
