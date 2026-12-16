/** Dashboard: client/web/src/features/student/dashboard.tsx, mobile Lumina composition. */
import React from 'react';
import {Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {CollegePhotoCard} from '@mobile/components/ui/CollegePhotoCard';
import {LuminaBadge, LuminaCard, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {CountUp, SpringPressable} from '@mobile/components/ui/motion';
import {L, T} from '@mobile/components/ui/tokens';
import {useAuth} from '@mobile/lib/auth';
import {profileCompletion} from '@mobile/lib/profile-completion';
import {useApplications, useColleges, useDrafts, useImportantDates, useStudentProfile, useToggleCompare, useToggleSave} from './hooks';

function Stat({label, value, suffix = ''}: {label: string; value: number; suffix?: string}) {return <View style={styles.stat}><View style={styles.statValueRow}><CountUp value={value} style={styles.statValue}/>{suffix ? <Text style={styles.statValue}>{suffix}</Text> : null}</View><Text style={styles.statLabel}>{label}</Text></View>;}
function Action({label, onPress, secondary = false}: {label: string; onPress: () => void; secondary?: boolean}) {return <SpringPressable label={label} onPress={onPress} style={[styles.action, secondary && styles.secondary]} textStyle={[styles.actionText, secondary && styles.secondaryText]}/>;}
// Journey checklist mirrors the web dashboard's 5-step "get started" ring
// (client/web/src/features/student/dashboard.tsx journeySteps): profile exists /
// tenth+twelfth / saved>0 / apps>0 / any past-submitted. Checkmarks resolve to
// the SAME checks as web, so the journey ring % agrees across surfaces.
const JOURNEY = [
  {label: 'Create your profile', to: {tab: 'Profile', params: {tab: 'personal'}}, check: (p: any) => !!p},
  {label: 'Add academic details', to: {tab: 'Profile', params: {tab: 'academic'}}, check: (p: any) => !!(p?.academic?.tenth && p?.academic?.twelfth)},
  {label: 'Explore colleges', to: {tab: 'Search', params: {}}, check: (_p: any, saved: number) => saved > 0},
  {label: 'Submit an application', to: {tab: 'Search', params: {}}, check: (_p: any, _saved: number, apps: any[]) => apps.length > 0},
  {label: 'Track your status', to: {tab: 'Applications', params: {}}, check: (_p: any, _saved: number, apps: any[]) => apps.some((app: any) => app.status !== 'submitted')},
];
export function DashboardScreen({navigation}: any) {
  const {user} = useAuth();
  const {data: profile, isLoading} = useStudentProfile();
  const {data: applications} = useApplications();
  const {data: drafts} = useDrafts();
  const {data: colleges} = useColleges({limit: 3, sort: 'rating'});
  const {data: dates} = useImportantDates();
  const save = useToggleSave();
  const compare = useToggleCompare();
  if (isLoading) {return <LuminaLoading/>;}
  const apps = applications?.applications || [];
  const active = apps.filter((app: any) => app.status !== 'confirmed' && app.status !== 'rejected');
  const offers = apps.filter((app: any) => app.status === 'offer' || app.status === 'confirmed');
  const completion = profileCompletion(profile?.profile);
  return <LuminaScreen><LuminaCard style={styles.hero}><Text style={styles.eyebrow}>YOUR STUDENT PORTAL</Text><Text style={styles.welcome}>Welcome back, {user?.name?.split(' ')[0] || 'student'}</Text><Text style={styles.heroCopy}>Your next college decision starts here.</Text><View style={styles.heroActions}><Action label="Explore colleges" onPress={() => navigation.navigate('Search')}/><Action label="Applications" secondary onPress={() => navigation.navigate('Applications')}/></View></LuminaCard>
    <SectionTitle>YOUR JOURNEY</SectionTitle><View style={styles.stats}><Stat label="Active apps" value={active.length}/><Stat label="Saved" value={profile?.saved_colleges?.length || 0}/><Stat label="Offers" value={offers.length}/><Stat label="Profile" value={completion} suffix="%"/></View>
    <LuminaCard><SectionTitle>GET STARTED</SectionTitle>{JOURNEY.map((step, index) => {const done = step.check(profile?.profile, profile?.saved_colleges?.length || 0, apps); return <Pressable key={step.label} style={styles.row} onPress={() => navigation.navigate(step.to.tab as any, step.to.params)}><Text style={styles.check}>{done ? '✓' : String(index + 1)}</Text><View style={styles.stepCopy}><Text style={styles.rowTitle}>{step.label}</Text>{!done && <Text style={styles.rowMeta}>Tap to complete →</Text>}</View></Pressable>;})}</LuminaCard>
    {drafts?.drafts?.length ? <LuminaCard><SectionTitle>CONTINUE APPLICATION</SectionTitle>{drafts.drafts.map((draft: any) => <Pressable key={draft.id} style={styles.row} onPress={() => navigation.navigate('Apply', {collegeId: draft.college_id, courseId: draft.course_id})}><Text style={styles.rowTitle}>Resume {draft.college_name || 'your application'}</Text><Text style={styles.rowMeta}>Step {Number(draft.step) + 1} of 5 →</Text></Pressable>)}</LuminaCard> : null}
    <SectionTitle>APPLICATION STATUS</SectionTitle>{apps.length ? apps.slice(0, 3).map((app: any) => <Pressable key={app.id} onPress={() => navigation.navigate('Applications', {focus: app.id})}><LuminaCard><Text style={styles.rowTitle}>{app.college_name || app.app_number}</Text><Text style={styles.rowMeta}>{app.course_name || app.course_id}</Text><LuminaBadge label={app.status.replaceAll('_', ' ')}/></LuminaCard></Pressable>) : <LuminaCard><Text style={styles.rowMeta}>Your applications will appear here.</Text></LuminaCard>}
    <SectionTitle>RECOMMENDED COLLEGES</SectionTitle><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>{colleges?.colleges?.map((college: any) => <View key={college.id} style={styles.railCard}><CollegePhotoCard college={college} onOpen={() => navigation.navigate('CollegeProfile', {id: college.id})} onSave={() => save.mutate(college.id)} onCompare={() => compare.mutate(college.id)} saved={profile?.saved_colleges?.includes(college.id)} compared={profile?.compare_list?.includes(college.id)}/></View>)}</ScrollView>
    <SectionTitle>IMPORTANT DATES</SectionTitle>{dates?.important_dates?.length ? dates.important_dates.map((date: any) => <Pressable key={date.id} onPress={() => {if (date.link) {Linking.openURL(date.link).catch(() => Alert.alert('Date', date.title));} else {Alert.alert(date.title, `${date.category || 'Admission'} · ${date.due_date}`);}}}><LuminaCard><Text style={styles.rowTitle}>{date.title}</Text><Text style={styles.rowMeta}>{date.category} · {date.due_date}</Text></LuminaCard></Pressable>) : <LuminaCard><Text style={styles.rowMeta}>No important dates published yet.</Text></LuminaCard>}
  </LuminaScreen>;
}
const styles = StyleSheet.create({hero: {backgroundColor: T.trust}, eyebrow: {fontSize: 10, fontWeight: '800', letterSpacing: 1.3, color: T.surface}, welcome: {fontSize: 27, fontWeight: '700', color: T.surface, marginTop: 10}, heroCopy: {fontSize: 14, color: T.surface, marginTop: 8}, heroActions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18}, action: {height: 44, paddingHorizontal: 13, backgroundColor: T.action, borderRadius: 14, alignItems: 'center', justifyContent: 'center'}, secondary: {backgroundColor: T.surface}, actionText: {color: T.surface, fontWeight: '700', fontSize: 12}, secondaryText: {color: T.trust}, stats: {flexDirection: 'row', flexWrap: 'wrap', gap: 10}, stat: {width: '48%', backgroundColor: L.card, borderRadius: 20, padding: 16, minHeight: 90}, statValueRow: {flexDirection: 'row', alignItems: 'baseline'}, statValue: {fontSize: 27, fontWeight: '700', color: L.foreground}, statLabel: {fontSize: 11, color: L.mutedForeground, marginTop: 5}, row: {paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12}, stepCopy: {flex: 1}, check: {width: 26, height: 26, borderRadius: 13, backgroundColor: L.muted, color: L.mutedForeground, textAlign: 'center', lineHeight: 26, fontWeight: '800', fontSize: 13}, rowTitle: {fontSize: 16, fontWeight: '700', color: L.foreground, flexShrink: 1}, rowMeta: {fontSize: 13, color: L.mutedForeground, marginTop: 5}, rail: {gap: 14}, railCard: {width: 280}});