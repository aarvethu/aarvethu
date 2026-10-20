/** Student Guide: client/web/src/features/student/guides.tsx and guide/hooks.ts.
 * Broadcast-lead flow (user-directed 2026-09-24): one 100-credit guide-agnostic
 * request, escrow-held; the first consultant to acquire it is assigned; cancel
 * refunds the hold. Students get 500 free credits at account opening and can
 * never top up. guidance_fee_default pricing is deliberately NOT shown. */
import React, {useDeferredValue, useState} from 'react';
import {Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {useCancelGuideRequest, useCollegeDetail, useColleges, useCreateGuidanceRequest, useGuideRequests, useReviewGuide, useSetGuideAccess, useStudentGuide, useWallet} from './hooks';

const REQUEST_FEE = 100;
const STATUS_LABEL: Record<string, string> = {requested: 'Waiting for a consultant', acquired: 'Consultant assigned', completed: 'Completed', cancelled: 'Cancelled'};

function Action({label, onPress, orange = false, secondary = false}: {label: string; onPress: () => void; orange?: boolean; secondary?: boolean}) {return <Pressable onPress={onPress} style={[styles.action, orange && styles.orange, secondary && styles.secondary]}><Text style={[styles.actionText, secondary && styles.secondaryText]}>{label}</Text></Pressable>;}
export function GuidesScreen({route}: any) {
  const {data: wallet, isLoading} = useWallet();
  const {data: requests} = useGuideRequests();
  const {data: dashboard} = useStudentGuide();
  const create = useCreateGuidanceRequest();
  const cancel = useCancelGuideRequest();
  const access = useSetGuideAccess();
  const review = useReviewGuide();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const searching = deferred.trim().length > 1;
  const {data: results} = useColleges(searching ? {query: deferred, limit: 6} : {limit: 0});
  const [collegeId, setCollegeId] = useState(route?.params?.collegeId || '');
  const {data: preselected} = useCollegeDetail(collegeId);
  const [note, setNote] = useState('');
  const [reviewFor, setReviewFor] = useState<any>(null);
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  if (isLoading) {return <LuminaLoading/>;}
  const collegeName = collegeId ? preselected?.college?.name || results?.colleges?.find((c: any) => c.id === collegeId)?.name || 'Selected college' : '';
  async function submit() {
    try {await create.mutateAsync({collegeId: collegeId || undefined, note}); Alert.alert('Guidance', 'Request submitted. 100 credits are held; the first consultant to accept it is assigned.'); setQuery(''); setNote(''); setCollegeId('');}
    catch (error) {Alert.alert('Guidance', error instanceof Error ? error.message : 'Could not request guidance.');}
  }
  async function reviewSelected() {
    try {await review.mutateAsync({guideId: reviewFor.guide_id, requestId: reviewFor.id, rating: Number(rating), comment}); setReviewFor(null); setComment('');}
    catch (error) {Alert.alert('Review', error instanceof Error ? error.message : 'Could not save review.');}
  }
  return <LuminaScreen><LuminaCard><Text style={styles.title}>{wallet?.balance ?? 0} Credits</Text><LuminaBadge label="Sandbox ledger · no money collected" tone="action"/><Text style={styles.copy}>Requests hold {REQUEST_FEE} of the 500 free credits you received when your account opened — cancelling while pending returns the hold, and there is no top-up. On completion the held credits pay out to the consultant.</Text>{wallet?.holds?.length ? <Text style={styles.copy}>{wallet.holds.filter((hold: any) => hold.status === 'held').length} credit holds active</Text> : null}</LuminaCard>
    {dashboard?.enrollment && <LuminaCard><SectionTitle>YOUR GUIDE</SectionTitle><Text style={styles.itemTitle}>{dashboard.enrollment.guide_name}</Text><Text style={styles.copy}>Stage: {String(dashboard.enrollment.stage || '').replaceAll('_', ' ')}</Text><Action label={dashboard.enrollment.access_granted ? 'Revoke profile access' : 'Grant profile access'} onPress={() => access.mutate({guideId: dashboard.enrollment.guide_id, granted: !dashboard.enrollment.access_granted})}/></LuminaCard>}
    <SectionTitle>YOUR REQUESTS</SectionTitle>{requests?.requests?.length ? requests.requests.map((item: any) => <LuminaCard key={item.id}><Text style={styles.itemTitle}>{item.college_name || 'Guidance request'}</Text><LuminaBadge label={STATUS_LABEL[item.status] || item.status.replaceAll('_', ' ')} tone={item.status === 'completed' ? 'success' : item.status === 'cancelled' ? 'neutral' : item.status === 'acquired' ? 'action' : 'neutral'}/><Text style={styles.copy}>{item.fee_credits} credits held{item.student_note ? ` · ${item.student_note}` : ''}</Text><View style={styles.actions}>{item.status === 'requested' && <Action label="Cancel & refund hold" onPress={() => Alert.alert('Cancel guidance', 'Release the hold and cancel?', [{text: 'Back'}, {text: 'Cancel request', onPress: () => cancel.mutate(item.id)}])}/ >}{item.status === 'completed' && item.guide_id && <Action label="Leave review" onPress={() => setReviewFor(item)}/>}</View></LuminaCard>) : <LuminaEmpty title="No guidance requests" body="Submit one request — the first available consultant will be assigned."/>}
    <SectionTitle>REQUEST GUIDANCE</SectionTitle><LuminaCard><Text style={styles.copy}>One request at a time. Mention a college to focus the help, or leave it unset for any campus.</Text><TextInput style={styles.input} placeholder="Search a college (optional)" value={query} onChangeText={setQuery}/>
      {searching && results?.colleges?.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{results.colleges.map((college: any) => <Pressable key={college.id} onPress={() => {setCollegeId(college.id); setQuery('');}} style={[styles.chip, collegeId === college.id && styles.selected]}><Text style={styles.chipText}>{college.name}</Text></Pressable>)}</ScrollView> : null}
      {!searching && collegeId ? <Text style={styles.meta}>College: {collegeName}</Text> : null}
      {!searching && collegeId ? <Action label="Clear college" secondary onPress={() => {setCollegeId(''); setQuery('');}}/> : null}
      <TextInput style={styles.input} multiline placeholder="What guidance do you need?" value={note} onChangeText={setNote}/>
      <Action label={create.isPending ? 'Submitting…' : `Submit request · holds ${REQUEST_FEE} credits`} orange onPress={() => {void submit();}}/>
    </LuminaCard>
    <Modal visible={!!reviewFor} transparent animationType="slide" onRequestClose={() => setReviewFor(null)}><View style={styles.backdrop}><LuminaCard><Text style={styles.title}>Review your guide</Text><TextInput style={styles.input} keyboardType="number-pad" placeholder="Rating 1 to 5" value={rating} onChangeText={setRating}/><TextInput style={styles.input} multiline placeholder="Share your experience" value={comment} onChangeText={setComment}/><View style={styles.actions}><Action label="Close" onPress={() => setReviewFor(null)}/><Action label="Post review" orange onPress={() => {void reviewSelected();}}/></View></LuminaCard></View></Modal>
  </LuminaScreen>;
}
const styles = StyleSheet.create({title: {fontSize: 24, fontWeight: '600', color: L.foreground}, itemTitle: {fontSize: 18, fontWeight: '600', color: L.foreground}, copy: {fontSize: 14, lineHeight: 21, color: L.mutedForeground, marginTop: 8}, meta: {fontSize: 12, color: T.trust, marginTop: 8}, badges: {flexDirection: 'row', gap: 8, marginTop: 10}, chips: {gap: 8, paddingVertical: 10}, chip: {height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: L.border, justifyContent: 'center'}, selected: {borderColor: T.trust, backgroundColor: 'rgba(0,82,204,0.08)'}, chipText: {fontSize: 13, color: L.mutedForeground}, actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14}, action: {minHeight: 44, borderRadius: 14, paddingHorizontal: 12, backgroundColor: T.trust, alignItems: 'center', justifyContent: 'center'}, orange: {backgroundColor: T.action}, secondary: {backgroundColor: T.surface, borderWidth: 1, borderColor: T.trust}, actionText: {fontSize: 12, color: T.surface, fontWeight: '700'}, secondaryText: {color: T.trust}, backdrop: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)', padding: 16}, input: {minHeight: 58, borderWidth: 1, borderColor: L.border, color: L.foreground, borderRadius: 14, paddingHorizontal: 12, marginTop: 16}});