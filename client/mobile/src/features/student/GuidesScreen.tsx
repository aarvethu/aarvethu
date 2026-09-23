/** Student Guide: client/web/src/features/student/guides.tsx and guide/hooks.ts. */
import React, {useState} from 'react';
import {Alert, Modal, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {useCancelGuideRequest, useGuideRequests, useGuides, useRequestGuide, useReviewGuide, useSetGuideAccess, useStudentGuide, useTopUpWallet, useWallet} from './hooks';

function Action({label, onPress, orange = false}: {label: string; onPress: () => void; orange?: boolean}) {return <Pressable onPress={onPress} style={[styles.action, orange && styles.orange]}><Text style={styles.actionText}>{label}</Text></Pressable>;}
export function GuidesScreen() {
  const {data: guides, isLoading} = useGuides();
  const {data: wallet} = useWallet();
  const {data: requests} = useGuideRequests();
  const {data: dashboard} = useStudentGuide();
  const topup = useTopUpWallet();
  const requestGuide = useRequestGuide();
  const cancel = useCancelGuideRequest();
  const access = useSetGuideAccess();
  const review = useReviewGuide();
  const [selected, setSelected] = useState<any>(null);
  const [note, setNote] = useState('');
  const [reviewFor, setReviewFor] = useState<any>(null);
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  if (isLoading) {return <LuminaLoading/>;}
  async function requestSelected() {
    try {await requestGuide.mutateAsync({guideId: selected.user_id, note}); setSelected(null); setNote(''); Alert.alert('Guidance', 'Request submitted. Credits are held until completion or cancellation.');}
    catch (error) {Alert.alert('Guidance', error instanceof Error ? error.message : 'Could not request guidance.');}
  }
  async function reviewSelected() {
    try {await review.mutateAsync({guideId: reviewFor.guide_id, requestId: reviewFor.id, rating: Number(rating), comment}); setReviewFor(null); setComment('');}
    catch (error) {Alert.alert('Review', error instanceof Error ? error.message : 'Could not save review.');}
  }
  return <LuminaScreen><LuminaCard><Text style={styles.title}>{wallet?.balance ?? 0} Credits</Text><LuminaBadge label="Sandbox ledger · no money collected" tone="action"/><Text style={styles.copy}>Guidance fees move into a hold, refund on cancellation, and pay out to the guide on completion.</Text><Action label={topup.isPending ? 'Topping up…' : 'Top up 500 credits · mock gateway'} orange onPress={() => topup.mutate(500)}/></LuminaCard>
    {dashboard?.enrollment && <LuminaCard><SectionTitle>YOUR GUIDE</SectionTitle><Text style={styles.itemTitle}>{dashboard.enrollment.guide_name}</Text><Text style={styles.copy}>Stage: {dashboard.enrollment.stage}</Text><Action label={dashboard.enrollment.access_granted ? 'Revoke profile access' : 'Grant profile access'} onPress={() => access.mutate({guideId: dashboard.enrollment.guide_id, granted: !dashboard.enrollment.access_granted})}/></LuminaCard>}
    <SectionTitle>YOUR REQUESTS</SectionTitle>{requests?.requests?.length ? requests.requests.map((item: any) => <LuminaCard key={item.id}><Text style={styles.itemTitle}>{item.guide_name || 'Guide'} · {item.status}</Text><Text style={styles.copy}>{item.fee_credits} credits · {item.student_note}</Text><View style={styles.actions}>{item.status === 'requested' && <Action label="Cancel & refund hold" onPress={() => Alert.alert('Cancel guidance', 'Release the hold and cancel?', [{text: 'Back'}, {text: 'Cancel request', onPress: () => cancel.mutate(item.id)}])}/ >}{item.status === 'completed' && <Action label="Leave review" onPress={() => setReviewFor(item)}/>}</View></LuminaCard>) : <LuminaEmpty title="No guidance requests" body="Find a guide below to get started."/>}
    <SectionTitle>STUDENT GUIDES</SectionTitle>{guides?.guides?.map((guide: any) => <LuminaCard key={guide.user_id}><Text style={styles.itemTitle}>{guide.display_name}</Text><Text style={styles.copy}>{guide.headline}</Text><View style={styles.badges}><LuminaBadge label={`★ ${guide.rating_avg || 'New'}`}/>{guide.verified && <LuminaBadge label="Verified" tone="success"/>}</View><Text style={styles.copy}>{guide.experience_years} years · {guide.guidance_fee_default} credits</Text><Text style={styles.copy}>{(guide.specialties || []).join(' · ')}</Text><View style={styles.actions}><Action label="Request guidance" orange onPress={() => setSelected(guide)}/></View></LuminaCard>)}
    <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}><View style={styles.backdrop}><LuminaCard><Text style={styles.title}>Request {selected?.display_name}</Text><Text style={styles.copy}>{selected?.guidance_fee_default} credits will be held from your sandbox wallet.</Text><TextInput style={styles.input} multiline placeholder="What guidance do you need?" value={note} onChangeText={setNote}/><View style={styles.actions}><Action label="Close" onPress={() => setSelected(null)}/><Action label="Send request" orange onPress={() => {void requestSelected();}}/></View></LuminaCard></View></Modal>
    <Modal visible={!!reviewFor} transparent animationType="slide" onRequestClose={() => setReviewFor(null)}><View style={styles.backdrop}><LuminaCard><Text style={styles.title}>Review your guide</Text><TextInput style={styles.input} keyboardType="number-pad" placeholder="Rating 1 to 5" value={rating} onChangeText={setRating}/><TextInput style={styles.input} multiline placeholder="Share your experience" value={comment} onChangeText={setComment}/><View style={styles.actions}><Action label="Close" onPress={() => setReviewFor(null)}/><Action label="Post review" orange onPress={() => {void reviewSelected();}}/></View></LuminaCard></View></Modal>
  </LuminaScreen>;
}
const styles = StyleSheet.create({title: {fontSize: 24, fontWeight: '600', color: L.foreground}, itemTitle: {fontSize: 18, fontWeight: '600', color: L.foreground}, copy: {fontSize: 14, lineHeight: 21, color: L.mutedForeground, marginTop: 8}, badges: {flexDirection: 'row', gap: 8, marginTop: 10}, actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14}, action: {minHeight: 44, borderRadius: 14, paddingHorizontal: 12, backgroundColor: T.trust, alignItems: 'center', justifyContent: 'center'}, orange: {backgroundColor: T.action}, actionText: {fontSize: 12, color: T.surface, fontWeight: '700'}, backdrop: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)', padding: 16}, input: {minHeight: 58, borderWidth: 1, borderColor: L.border, color: L.foreground, borderRadius: 14, paddingHorizontal: 12, marginTop: 16}});
