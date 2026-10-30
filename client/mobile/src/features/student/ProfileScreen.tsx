/** Student profile: client/web/src/features/student/profile.tsx, architecture §6.1. */
import React, {useEffect, useState} from 'react';
import {Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {LuminaCard, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {CompletionRing} from '@mobile/components/ui/CompletionRing';
import {T} from '@mobile/components/ui/tokens';
import {DISTRICTS_BY_STATE, INDIA_STATES} from '@mobile/lib/india';
import {profileCompletion} from '@mobile/lib/profile-completion';
import {useAuth} from '@mobile/lib/auth';
import {detectLocation} from '@mobile/native/location';
import {branchesForDegree, degreesIn, useCollegeDetail, useColleges, useCourseDefinitions, useSaveProfile, useStudentProfile} from './hooks';
import {KycSection} from './KycSection';

type Section = 'personal' | 'academic' | 'preferences' | 'kyc' | 'account';
const sections: Section[] = ['personal', 'academic', 'preferences', 'kyc', 'account'];
type Form = Record<string, string>;
const fields: Record<Exclude<Section, 'account' | 'kyc'>, Array<[string, string]>> = {
  personal: [['dob', 'Date of birth'], ['gender', 'Gender'], ['address', 'Address'], ['pin', 'PIN code']],
  academic: [['tenth', 'Class 10 result'], ['tenth_year', 'Class 10 year'], ['twelfth', 'Class 12 result'], ['twelfth_year', 'Class 12 year'], ['diploma', 'Diploma'], ['degree', 'Degree'], ['entrance_exam', 'Entrance exam'], ['marks', 'Exam marks']],
  // stream/degree/course cascade is rendered separately below (platform taxonomy).
  // placement is deliberately NOT a field: Go's PreferenceInfo has no such key
  // (student/model.go) and would silently drop it — a tolerated junk key fixed by
  // omitting it (mobile-parity drift ledger #141).
  preferences: [['budget', 'Budget'], ['hostel', 'Hostel preference'], ['study_mode', 'Study mode'], ['career_interests', 'Career interests']],
};

function Select({label, options, value, onChange}: {label: string; options: readonly string[]; value: string; onChange: (value: string) => void}) {
  return <View><Text style={styles.label}>{label}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{options.map(option => <Pressable key={option} onPress={() => onChange(option)} style={[styles.chip, value === option && styles.selected]}><Text style={[styles.chipText, value === option && styles.selectedText]}>{option}</Text></Pressable>)}</ScrollView></View>;
}
function Field({label, value, onChange}: {label: string; value: string; onChange: (value: string) => void}) {
  return <View><Text style={styles.label}>{label}</Text><TextInput style={styles.input} value={value} onChangeText={onChange} placeholder={label}/></View>;
}

export function ProfileScreen({route}: any) {
  const [section, setSection] = useState<Section>(sections.includes(route?.params?.tab) ? route.params.tab : 'personal');
  const {data, isLoading} = useStudentProfile();
  const {user, logout} = useAuth();
  const profile = data?.profile;
  const [form, setForm] = useState<Form>({});
  const [detecting, setDetecting] = useState(false);
  const savePersonal = useSaveProfile('personal');
  const saveAcademic = useSaveProfile('academic');
  const savePreferences = useSaveProfile('preferences');
  const {data: taxonomy} = useCourseDefinitions();
  const {data: collegeList} = useColleges({limit: 100});
  const {data: collegeDetail} = useCollegeDetail(form.college_id || '');
  const definitions = taxonomy?.definitions || [];
  const degrees = degreesIn(definitions);
  const branches = branchesForDegree(definitions, form.degree || '');
  const degreeIsCurrent = !form.degree || degrees.includes(form.degree);
  const degreeValue = degreeIsCurrent ? form.degree : '';
  useEffect(() => {setForm((profile?.[section as keyof typeof profile] || {}) as Form);}, [profile, section]);
  function update(key: string, value: string) {setForm(previous => ({...previous, [key]: value}));}
  async function detect() {
    setDetecting(true);
    try {
      const found = await detectLocation();
      setForm(previous => ({...previous, state: found.state, district: found.district, city: found.city}));
      if (!found.state) {Alert.alert('Location', 'We could not match your location to a supported state. Pick it manually.');}
    } catch (error) {Alert.alert('Location', error instanceof Error ? error.message : 'Could not detect your location.');}
    finally {setDetecting(false);}
  }
  async function save() {
    try {
      const mutation = section === 'personal' ? savePersonal : section === 'academic' ? saveAcademic : savePreferences;
      await mutation.mutateAsync(form);
      Alert.alert('Profile', 'Section saved.');
    } catch (error) {Alert.alert('Profile', error instanceof Error ? error.message : 'Could not save.');}
  }
  const collegeOptions = (collegeList?.colleges || []).map((college: any) => college.name);
  const collegeCourseOptions = (collegeDetail?.college?.courses || []).filter((course: any) => !course.archived).map((course: any) => course.name);
  return <LuminaScreen><LuminaCard><View style={styles.header}><View style={styles.headerCopy}><Text style={styles.title}>{user?.name || 'Your'} profile</Text><Text style={styles.copy}>Keep your details current for better recommendations.</Text></View><CompletionRing value={profileCompletion(profile)}/></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{sections.map(item => <Pressable key={item} style={[styles.chip, section === item && styles.selected]} onPress={() => setSection(item)}><Text style={[styles.chipText, section === item && styles.selectedText]}>{item[0].toUpperCase() + item.slice(1)}</Text></Pressable>)}</ScrollView></LuminaCard>
    {isLoading ? <LuminaCard><Text style={styles.copy}>Loading profile…</Text></LuminaCard> : <LuminaCard><SectionTitle>{section.toUpperCase()}</SectionTitle>
      {section === 'account' ? <><Text style={styles.copy}>Mobile: {user?.mobile || '—'}</Text><Text style={styles.copy}>Email: {user?.email || '—'}</Text><Text style={styles.copy}>Role: Student</Text><Text style={styles.copy}>ID: {user?.id || '—'}</Text><Text style={styles.copy}>Status: {user?.suspended ? 'Suspended' : 'Active'}</Text><Pressable style={styles.action} onPress={() => {void logout();}}><Text style={styles.actionText}>Log out</Text></Pressable></> : section === 'kyc' ? <KycSection/> : <>
        {section === 'personal' && <><Pressable style={[styles.action, styles.locate]} disabled={detecting} onPress={() => {void detect();}}><Text style={styles.locateText}>{detecting ? 'Detecting…' : 'Detect my location'}</Text></Pressable><Select label="State" value={form.state || ''} options={INDIA_STATES} onChange={value => setForm(previous => ({...previous, state: value, district: '', city: ''}))}/><Select label="District" value={form.district || ''} options={DISTRICTS_BY_STATE[form.state] || []} onChange={value => update('district', value)}/><Field label="City" value={form.city || ''} onChange={value => update('city', value)}/></>}
        {section === 'preferences' && <>
          <Select label="Preferred degree" value={degreeValue || ''} options={degrees} onChange={value => setForm(previous => ({...previous, degree: value, interest_course: ''}))}/>
          {form.degree ? <Select label="Preferred course" value={form.interest_course || ''} options={branches} onChange={value => update('interest_course', value)}/> : <Text style={styles.copy}>Select a degree first.</Text>}
          {form.degree && !degreeIsCurrent && <Text style={styles.hint}>We no longer offer {form.degree} in our course catalogue — please pick a current degree.</Text>}
          <Select label="Preferred college (optional)" value={form.college_id ? (collegeList?.colleges || []).find((c: any) => c.id === form.college_id)?.name || form.college_id : ''} options={collegeOptions} onChange={value => {const match = (collegeList?.colleges || []).find((c: any) => c.name === value); setForm(previous => ({...previous, college_id: match?.id || '', course: ''}));}}/>
          {form.college_id ? <Select label="Preferred course at that college" value={form.course || ''} options={collegeCourseOptions} onChange={value => update('course', value)}/> : <Text style={styles.hint}>Select a preferred college to pick one of its courses.</Text>}
        </>}
        {fields[section].map(([key, label]) => <Field key={key} label={label} value={form[key] || ''} onChange={value => update(key, value)}/>)}<Pressable style={styles.action} onPress={() => {void save();}}><Text style={styles.actionText}>Save {section}</Text></Pressable></>}
    </LuminaCard>}
  </LuminaScreen>;
}

const styles = StyleSheet.create({header: {flexDirection: 'row', alignItems: 'center', gap: 12}, headerCopy: {flex: 1}, title: {fontSize: 24, fontWeight: '600', color: T.ink}, copy: {fontSize: 14, lineHeight: 21, color: T.body, marginTop: 6}, hint: {fontSize: 12, lineHeight: 18, color: T.body, marginTop: 8, fontStyle: 'italic'}, chips: {gap: 8, paddingVertical: 10}, chip: {paddingHorizontal: 14, height: 40, borderRadius: 20, borderWidth: 1, borderColor: T.border, alignItems: 'center', justifyContent: 'center'}, selected: {backgroundColor: 'rgba(0,82,204,0.08)', borderColor: T.trust}, chipText: {fontSize: 13, color: T.body, fontWeight: '600'}, selectedText: {color: T.trust}, label: {fontSize: 12, fontWeight: '700', color: T.body, marginTop: 16, marginBottom: 6}, input: {minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: T.border, paddingHorizontal: 12, color: T.ink}, action: {minHeight: 48, borderRadius: 14, backgroundColor: T.trust, alignItems: 'center', justifyContent: 'center', marginTop: 20}, locate: {backgroundColor: T.surface, borderWidth: 1, borderColor: T.trust, marginTop: 4, marginBottom: 4}, locateText: {color: T.trust, fontWeight: '700'}, actionText: {color: T.surface, fontWeight: '700'}});