/** Remaining student surfaces: saved colleges, engagement, and legal content. */
import React, {useState} from 'react';
import {Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {CollegePhotoCard} from '@mobile/components/ui/CollegePhotoCard';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {useChatMessages, useChats, useColleges, useLegalDoc, useMarkNotificationsRead, useNotifications, useSendChatMessage, useStudentProfile, useToggleCompare, useToggleSave} from './hooks';
import {STATUS_FLOW, STATUS_LABEL} from '@mobile/lib/admissions-constants';

export function SavedCollegesScreen({navigation}: any) {
  const {data: profile, isLoading} = useStudentProfile();
  const {data: catalog} = useColleges({limit: 100});
  const save = useToggleSave();
  const compare = useToggleCompare();
  if (isLoading) {return <LuminaLoading/>;}
  const saved = (catalog?.colleges || []).filter((college: any) => profile?.saved_colleges?.includes(college.id));
  return <SafeAreaView edges={[]} style={styles.screen}><FlatList data={saved} keyExtractor={item => item.id} contentContainerStyle={styles.list} ListHeaderComponent={<SectionTitle>SAVED COLLEGES</SectionTitle>} renderItem={({item}) => <CollegePhotoCard college={item} onOpen={() => navigation.navigate('CollegeProfile', {id: item.id})} onSave={() => save.mutate(item.id)} onCompare={() => compare.mutate(item.id)} saved compared={profile?.compare_list?.includes(item.id)}/>} ListEmptyComponent={<LuminaEmpty title="No saved colleges" body="Save colleges from Search to build your shortlist."/>}/></SafeAreaView>;
}
export function NotificationsScreen() {
  const {data, isLoading} = useNotifications();
  const read = useMarkNotificationsRead();
  if (isLoading) {return <LuminaLoading/>;}
  return <LuminaScreen><LuminaCard><Text style={styles.title}>Notifications</Text><Action label="Mark all read" onPress={() => read.mutate()}/></LuminaCard>{data?.notifications?.length ? data.notifications.map((notice: any) => <LuminaCard key={notice.id}><LuminaBadge label={notice.read ? 'Read' : 'New'} tone={notice.read ? 'neutral' : 'success'}/><Text style={styles.copy}>{notice.text}</Text><Text style={styles.meta}>{String(notice.created_at).slice(0, 10)}</Text></LuminaCard>) : <LuminaEmpty title="All caught up" body="Notifications will appear here."/>}</LuminaScreen>;
}
export function ChatsScreen({navigation}: any) {
  const {data, isLoading} = useChats();
  if (isLoading) {return <LuminaLoading/>;}
  return <LuminaScreen><SectionTitle>MESSAGES</SectionTitle>{data?.chats?.length ? data.chats.map((chat: any) => <Pressable key={chat.id} onPress={() => navigation.navigate('Chat', {id: chat.id, title: chat.college_name})}><LuminaCard><Text style={styles.title}>{chat.college_name}</Text><Text style={styles.meta}>Updated {String(chat.updated_at).slice(0, 10)}</Text></LuminaCard></Pressable>) : <LuminaEmpty title="No chats yet" body="Ask a college a question from its profile."/>}</LuminaScreen>;
}
export function ChatScreen({route}: any) {
  const id: string = route.params.id;
  const {data, isLoading} = useChatMessages(id);
  const send = useSendChatMessage();
  const [message, setMessage] = useState('');
  function submit() {if (!message.trim()) {return;} send.mutate({id, body: message.trim()}); setMessage('');}
  if (isLoading) {return <LuminaLoading/>;}
  const messages = [...(data?.messages || [])].reverse();
  return <SafeAreaView edges={['bottom']} style={styles.screen}><FlatList inverted data={messages} keyExtractor={item => item.id} contentContainerStyle={styles.list} renderItem={({item}) => <View style={[styles.bubble, item.sender === 'student' && styles.mine]}><Text style={styles.copy}>{item.text}</Text><Text style={styles.meta}>{String(item.created_at).slice(11, 16)}</Text></View>} ListEmptyComponent={<LuminaEmpty title="Start the conversation" body="Ask the college a question below."/>}/><View style={styles.composer}><TextInput style={styles.input} value={message} onChangeText={setMessage} placeholder="Write a message"/><Action label="Send" onPress={submit}/></View></SafeAreaView>;
}
// All five published legal documents, matching web /guidelines (AGENTS §6.1bf):
// each doc has its own URL and version.
export function GuidelinesScreen() {
  // Five legal docs, one explicit hook call each (rules-of-hooks).
  const terms = useLegalDoc('terms');
  const fees = useLegalDoc('fee_schedule');
  const sla = useLegalDoc('service_levels');
  const refund = useLegalDoc('refund_policy');
  const privacy = useLegalDoc('privacy');
  const docs: Array<[string, string, any]> = [['terms', 'Terms & Conditions', terms], ['fee_schedule', 'Fee Schedule', fees], ['service_levels', 'Service Levels', sla], ['refund_policy', 'Refund Policy', refund], ['privacy', 'Privacy Notice', privacy]];
  if (docs.some(doc => doc[2].isLoading)) {return <LuminaLoading/>;}
  return <LuminaScreen>
    <LuminaCard><SectionTitle>APPLICATION LIFECYCLE</SectionTitle>{STATUS_FLOW.map((status, index) => <View key={status} style={styles.stage}><Text style={styles.stageIndex}>{index + 1}</Text><Text style={styles.stageLabel}>{STATUS_LABEL[status] || status.replaceAll('_', ' ')}</Text></View>)}<Text style={styles.copy}>Your application moves through these stages; you can deep-link each one from the Applications screen.</Text></LuminaCard>
    {docs.map(([type, title, doc]) => <Pressable key={type} onPress={() => Alert.alert(title, `${doc?.data?.version ? `Version ${doc.data.version} · ${String(doc.data.updated_at || '').slice(0, 10)}\n\n` : ''}${doc?.data?.content || 'Document unavailable right now.'}`)}><LuminaCard><Text style={styles.title}>{title}</Text>{doc?.data?.version ? <Text style={styles.meta}>Version {doc.data.version} · Updated {String(doc.data.updated_at || '').slice(0, 10)}</Text> : null}<Text style={styles.copy} numberOfLines={4}>{doc?.data?.content || 'Document unavailable right now.'}</Text><Text style={styles.meta}>Tap for the full text</Text></LuminaCard></Pressable>)}
  </LuminaScreen>;
}
function Action({label, onPress}: {label: string; onPress: () => void}) {return <Pressable style={styles.action} onPress={onPress}><Text style={styles.actionText}>{label}</Text></Pressable>;}
const styles = StyleSheet.create({screen: {flex: 1, backgroundColor: L.background}, list: {padding: 16, gap: 12, flexGrow: 1}, title: {fontSize: 22, color: L.foreground, fontWeight: '600'}, copy: {fontSize: 14, lineHeight: 21, color: L.mutedForeground, marginTop: 10}, meta: {fontSize: 11, color: L.mutedForeground, marginTop: 7}, action: {minHeight: 44, alignSelf: 'flex-start', borderRadius: 14, backgroundColor: T.trust, paddingHorizontal: 14, justifyContent: 'center', marginTop: 10}, actionText: {color: T.surface, fontWeight: '700'}, bubble: {backgroundColor: L.card, maxWidth: '80%', borderRadius: 20, padding: 12}, mine: {alignSelf: 'flex-end', backgroundColor: 'rgba(0,82,204,0.08)'}, composer: {flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: L.card}, input: {flex: 1, height: 48, borderWidth: 1, borderColor: L.border, borderRadius: 24, paddingHorizontal: 14, color: L.foreground}, stage: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: L.border}, stageIndex: {width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,82,204,0.08)', color: T.trust, textAlign: 'center', lineHeight: 24, fontWeight: '800', fontSize: 12}, stageLabel: {fontSize: 14, color: L.foreground, fontWeight: '600'}});
