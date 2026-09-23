/** Compare: client/web/src/features/student/{compare,compare-picker,compare-tray}.tsx. */
import React, {useState} from 'react';
import {Alert, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {LuminaCard, LuminaEmpty, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {ComparePicker} from './ComparePicker';
import {useColleges, useStudentProfile, useToggleCompare} from './hooks';

const attributes: Array<[string, (college: any) => string]> = [
  ['City', college => `${college.city}, ${college.state}`],
  ['Ownership', college => college.ownership || '—'],
  ['Type', college => college.institution_type || '—'],
  ['NAAC', college => college.naac || '—'],
  ['Rating', college => college.rating ? `${college.rating} / 5` : '—'],
  ['Yearly tuition', college => college.min_tuition ? `₹${college.min_tuition.toLocaleString()}` : '—'],
  ['Courses', college => String(college.courses_count || '—')],
  ['Admissions', college => college.has_open_drive ? 'Open' : 'Check college'],
];
export function CompareScreen() {
  const {data: profile, isLoading} = useStudentProfile();
  const {data: catalog} = useColleges({limit: 100});
  const toggle = useToggleCompare();
  const [pickerOpen, setPickerOpen] = useState(false);
  const ids = profile?.compare_list || [];
  const selected = ids.map((id: string) => catalog?.colleges?.find((college: any) => college.id === id)).filter(Boolean);
  function choose(id: string) {
    if (!ids.includes(id) && ids.length >= 5) {Alert.alert('Compare', 'You can compare up to five colleges.'); return;}
    toggle.mutate(id);
  }
  if (isLoading) {return <LuminaLoading/>;}
  return <LuminaScreen><SectionTitle>COMPARE COLLEGES</SectionTitle><Text style={styles.copy}>Add up to five colleges. Swipe the table to compare details side by side.</Text>
    {selected.length ? <LuminaCard><View style={styles.table}><View style={styles.labels}><Text style={styles.headerLabel}>DETAIL</Text>{attributes.map(([name]) => <Text key={name} style={styles.rowLabel}>{name}</Text>)}</View><ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.columns}>{selected.map((college: any) => <View key={college.id} style={styles.column}><Text numberOfLines={2} style={styles.collegeName}>{college.name}</Text>{attributes.map(([name, read]) => <Text key={name} style={styles.value}>{read(college)}</Text>)}<Pressable onPress={() => choose(college.id)} style={styles.remove}><Text style={styles.removeText}>Remove</Text></Pressable></View>)}</ScrollView></View></LuminaCard> : <LuminaEmpty title="Nothing to compare" body="Choose colleges from Search or add them here."/>}
    <Pressable style={styles.action} onPress={() => setPickerOpen(true)}><Text style={styles.actionText}>Choose colleges · {ids.length}/5</Text></Pressable>
    <ComparePicker visible={pickerOpen} colleges={catalog?.colleges || []} selected={ids} onToggle={choose} onClose={() => setPickerOpen(false)}/>
  </LuminaScreen>;
}
const styles = StyleSheet.create({copy: {fontSize: 14, lineHeight: 21, color: L.mutedForeground}, table: {flexDirection: 'row'}, labels: {width: 106}, headerLabel: {height: 68, fontSize: 11, fontWeight: '800', color: L.mutedForeground, paddingTop: 8}, rowLabel: {height: 58, fontSize: 12, fontWeight: '700', color: L.foreground, paddingVertical: 10}, columns: {gap: 8}, column: {width: 152}, collegeName: {height: 68, fontSize: 15, fontWeight: '700', color: L.foreground}, value: {height: 58, fontSize: 13, color: L.mutedForeground, paddingVertical: 10}, remove: {minHeight: 44, justifyContent: 'center'}, removeText: {color: T.trust, fontWeight: '700'}, action: {height: 48, borderRadius: 14, backgroundColor: T.trust, justifyContent: 'center', alignItems: 'center'}, actionText: {color: T.surface, fontWeight: '700'}});
