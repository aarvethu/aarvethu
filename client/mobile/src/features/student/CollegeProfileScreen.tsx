/** Public college profile: client/web/src/components/college-profile and §6.1u. */
import React, {useState} from 'react';
import {Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {useCollegeDetail, useOpenChat, useStudentProfile, useToggleCompare, useToggleSave} from './hooks';

type Section = 'overview' | 'courses' | 'cutoffs' | 'reviews' | 'questions';
const sections: Section[] = ['overview', 'courses', 'cutoffs', 'reviews', 'questions'];
export function CollegeProfileScreen({route, navigation}: any) {
  const id: string = route.params.id;
  const {data, isLoading, error} = useCollegeDetail(id);
  const {data: profile} = useStudentProfile();
  const save = useToggleSave();
  const compare = useToggleCompare();
  const chat = useOpenChat();
  const [section, setSection] = useState<Section>(sections.includes(route.params?.s) ? route.params.s : 'overview');
  const [question, setQuestion] = useState('');
  const college = data?.college;
  if (isLoading) {return <LuminaLoading/>;}
  if (error || !college) {return <LuminaEmpty title="College unavailable" body="Please try again from Search."/>;}
  function openInMaps() {
    const query = encodeURIComponent(`${college.name}, ${college.city}, ${college.state}`);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`).catch(() => Alert.alert('Maps', 'No maps app is available on this device.'));
  }
  async function ask() {
    if (!question.trim()) {Alert.alert('Question', 'Write a question first.'); return;}
    try {const result: any = await chat.mutateAsync({collegeId: college.id, text: question.trim()}); setQuestion(''); navigation.navigate('Chat', {id: result.chat_id, title: college.name});}
    catch (failure) {Alert.alert('Question', failure instanceof Error ? failure.message : 'Could not send.');}
  }
  return <LuminaScreen dock={false}><LuminaCard style={styles.hero}>{college.image_url ? <Image source={{uri: college.image_url, cache: 'force-cache'}} style={styles.cover} resizeMode="cover"/> : null}<Text style={styles.title}>{college.name}</Text><Text style={styles.meta}>{college.city}, {college.state} · {college.ownership}</Text><View style={styles.badges}><LuminaBadge label={`★ ${college.rating || '—'}`}/>{college.naac && <LuminaBadge label={`NAAC ${college.naac}`} tone="success"/>}<LuminaBadge label={`From ₹${college.min_tuition?.toLocaleString() || '—'}/year`}/></View><View style={styles.actions}><Action label="Apply now" tone="action" onPress={() => navigation.navigate('Apply', {collegeId: college.id})}/><Action label={profile?.saved_colleges?.includes(id) ? 'Saved ♥' : 'Save ♡'} onPress={() => save.mutate(id)}/><Action label={profile?.compare_list?.includes(id) ? 'Comparing ✓' : 'Compare'} onPress={() => compare.mutate(id)}/><Action label="Open in Maps" onPress={openInMaps}/></View></LuminaCard>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>{sections.map(item => <Pressable key={item} style={[styles.tab, section === item && styles.activeTab]} onPress={() => setSection(item)}><Text style={[styles.tabText, section === item && styles.activeTabText]}>{item[0].toUpperCase() + item.slice(1)}</Text></Pressable>)}</ScrollView>
    <LuminaCard><SectionTitle>{section.toUpperCase()}</SectionTitle>{section === 'overview' && <Text style={styles.copy}>{college.description || 'College overview is being updated.'}</Text>}{section === 'courses' && (college.courses?.length ? college.courses.map((course: any) => <View key={course.id} style={styles.item}><Text style={styles.itemTitle}>{course.name}</Text><Text style={styles.meta}>{course.duration} · ₹{course.fees?.tuition?.toLocaleString() || '—'} tuition</Text><Action label="Apply" tone="action" onPress={() => navigation.navigate('Apply', {collegeId: college.id, courseId: course.id})}/></View>) : <Text style={styles.copy}>No courses published yet.</Text>)}{section === 'cutoffs' && <Text style={styles.copy}>{college.admission?.entrance_exam || 'Entrance exam'}: {college.admission?.cutoff || 'No published cutoff yet.'}</Text>}{section === 'reviews' && (college.reviews?.length ? college.reviews.map((review: any) => <View key={review.id} style={styles.item}><LuminaBadge label={`★ ${review.rating_value}`} tone="success"/><Text style={styles.copy}>{review.text}</Text></View>) : <Text style={styles.copy}>No reviews yet.</Text>)}{section === 'questions' && <><Text style={styles.copy}>Ask this college about admissions, courses, or campus life.</Text><TextInput style={styles.input} placeholder="Write your question" multiline value={question} onChangeText={setQuestion}/><Action label={chat.isPending ? 'Sending…' : 'Ask a question'} onPress={() => {void ask();}}/></>}</LuminaCard>
  </LuminaScreen>;
}
function Action({label, onPress, tone = 'trust'}: {label: string; onPress: () => void; tone?: 'trust' | 'action'}) {return <Pressable style={[styles.action, tone === 'action' && styles.orange]} onPress={onPress}><Text style={styles.actionText}>{label}</Text></Pressable>;}
const styles = StyleSheet.create({hero: {padding: 12}, cover: {width: '100%', aspectRatio: 16 / 9, borderRadius: 20, backgroundColor: L.muted}, title: {fontSize: 24, fontWeight: '600', color: L.foreground, marginTop: 14}, meta: {fontSize: 13, color: L.mutedForeground, marginTop: 6}, badges: {flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 12}, actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16}, action: {minHeight: 44, paddingHorizontal: 12, backgroundColor: T.trust, borderRadius: 14, justifyContent: 'center', alignItems: 'center'}, orange: {backgroundColor: T.action}, actionText: {color: T.surface, fontSize: 12, fontWeight: '700'}, tabs: {gap: 8}, tab: {height: 42, paddingHorizontal: 14, borderRadius: 21, borderWidth: 1, borderColor: L.border, justifyContent: 'center'}, activeTab: {borderColor: T.trust, backgroundColor: 'rgba(0,82,204,0.08)'}, tabText: {color: L.mutedForeground, fontWeight: '600'}, activeTabText: {color: T.trust}, copy: {fontSize: 14, lineHeight: 22, color: L.mutedForeground, marginTop: 12}, item: {paddingTop: 15, borderTopWidth: 1, borderColor: L.border, marginTop: 12}, itemTitle: {fontSize: 16, fontWeight: '700', color: L.foreground}, input: {minHeight: 80, borderWidth: 1, borderColor: L.border, borderRadius: 16, padding: 12, marginTop: 12, color: L.foreground}});
