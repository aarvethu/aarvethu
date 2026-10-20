/** Compare: client/web/src/features/student/{compare,compare-picker,compare-tray}.tsx. */
import React, {useMemo, useState} from 'react';
import {Alert, Pressable, ScrollView, Share, StyleSheet, Text, View} from 'react-native';
import {useQueries} from '@tanstack/react-query';
import {LuminaCard, LuminaEmpty, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {request} from '@mobile/lib/request';
import {ComparePicker} from './ComparePicker';
import {useStudentProfile, useToggleCompare} from './hooks';

// DISPLAY_ROWS mirrors web compare.tsx's 12 rows. NA fallback matches web's
// "Information not available yet."
const DISPLAY_ROWS: Array<[string, (college: any) => string]> = [
  ['Institution type', college => college.institution_type || '—'],
  ['Ownership', college => college.ownership || '—'],
  ['Fees (per year)', feeText],
  ['Rating', college => college.rating ? `${college.rating} ★ (${college.reviews_count || 0})` : '—'],
  ['AARVETHU Score', college => college.score ? `${college.score}/100` : '—'],
  ['Accreditation', college => college.legal?.naac || '—'],
  ['Placement rate', college => typeof college.placement?.percentage === 'number' ? `${college.placement.percentage}%` : '—'],
  ['Average package', college => college.placement?.avg_package || '—'],
  ['Highest package', college => college.placement?.highest_package || '—'],
  ['Hostel', college => (college.infra?.hostel_boys || college.infra?.hostel_girls) ? 'Available' : 'Not available'],
  ['Location', college => `${college.city}, ${college.state}`],
  ['Established', college => college.established_year ? String(college.established_year) : '—'],
];
function feeText(college: any): string {
  if (Number(college.min_tuition) > 0) {return `₹${college.min_tuition.toLocaleString()}`;}
  const fees = (college.courses || []).map((course: any) => course.fees?.tuition).filter((value: any) => Number(value) > 0);
  return fees.length ? `₹${Math.min(...fees).toLocaleString()}` : 'Information not available yet.';
}
function scoreColor(score: number): string {return score >= 90 ? T.growth : T.trust;}

// Export-only rows (web compare.tsx PDF_ROWS): Startup support + Career support
// are dropped from the on-screen table (image fidelity) but kept in the export
// so no data is lost when the comparison is shared. Same source the web PDF
// reads (college.startup_flags / career_flags), same "Information not available
// yet." fallback.
const EXPORT_ROWS: Array<[string, (college: any) => string]> = [
  ...DISPLAY_ROWS,
  ['Startup support', college => (college.startup_flags?.available as string) === 'available' ? 'Available' : (college.startup_flags?.available as string) === 'not_available' ? 'Not available' : 'Information not available yet.'],
  ['Career support', college => (college.career_flags && Object.values(college.career_flags).some(Boolean)) ? 'Available' : 'Information not available yet.'],
];

export function CompareScreen({navigation}: any) {
  const {data: profile, isLoading} = useStudentProfile();
  const toggle = useToggleCompare();
  const [pickerOpen, setPickerOpen] = useState(false);
  const ids = profile?.compare_list || [];
  // Web parity: one detail fetch per compare-list id (shares the ['college', id]
  // cache with CollegeProfile), not the catalog's flat rows.
  const queries = useQueries({queries: ids.map((id: string) => ({queryKey: ['college', id], queryFn: () => request(`/colleges/${id}`), staleTime: 5 * 60_000}))});
  const details = useMemo(() => queries.map(query => (query.data as {college?: any} | undefined)?.college).filter(Boolean), [queries]) as any[];
  const isLoadingDetails = queries.some(query => query.isPending);
  function choose(id: string) {
    if (!ids.includes(id) && ids.length >= 5) {Alert.alert('Compare', 'You can compare up to five colleges.'); return;}
    toggle.mutate(id);
  }
  async function shareReport() {
    if (!details.length) {return;}
    const lines = ['AARVETHU — Comparison Report'];
    details.forEach(college => {
      lines.push('');
      lines.push(`• ${college.name} (${college.city}, ${college.state})`);
      EXPORT_ROWS.forEach(([name, read]) => lines.push(`${name}: ${read(college)}`));
    });
    try {await Share.share({message: lines.join('\n')});} catch { /* Share dismissal is not an error. */ }
  }
  if (isLoading) {return <LuminaLoading/>;}
  return <LuminaScreen><SectionTitle>COMPARE COLLEGES</SectionTitle><Text style={styles.copy}>Add up to five colleges. Swipe the table to compare details side by side, or export the report to another app.</Text>
    {details.length ? <LuminaCard><View style={styles.table}><View style={styles.labels}><Text style={styles.headerLabel}>DETAIL</Text>{DISPLAY_ROWS.map(([name]) => <Text key={name} style={styles.rowLabel}>{name}</Text>)}</View><ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.columns}>{details.map((college: any) => <View key={college.id} style={styles.column}><Text numberOfLines={2} style={styles.collegeName}>{college.name}</Text>{DISPLAY_ROWS.map(([name, read]) => name === 'AARVETHU Score' && college.score ? <Text key={name} style={styles.score}><Text style={[styles.scoreBar, {backgroundColor: scoreColor(college.score)}]}> </Text> {read(college)}</Text> : <Text key={name} style={styles.value}>{read(college)}</Text>)}<Pressable onPress={() => navigation.navigate('CollegeProfile', {id: college.id})}><Text style={styles.removeText}>View profile</Text></Pressable><Pressable onPress={() => choose(college.id)}><Text style={styles.removeText}>Remove</Text></Pressable></View>)}</ScrollView></View><Pressable style={styles.share} onPress={() => {void shareReport();}}><Text style={styles.shareText}>Export report</Text></Pressable></LuminaCard> : isLoadingDetails ? <LuminaLoading/> : <LuminaEmpty title="Nothing to compare" body="Choose colleges from Search or add them here."/>}
    <Pressable style={styles.action} onPress={() => setPickerOpen(true)}><Text style={styles.actionText}>Choose colleges · {ids.length}/5</Text></Pressable>
    <ComparePicker visible={pickerOpen} selected={ids} onToggle={choose} onClose={() => setPickerOpen(false)}/>
  </LuminaScreen>;
}
const styles = StyleSheet.create({copy: {fontSize: 14, lineHeight: 21, color: L.mutedForeground}, table: {flexDirection: 'row'}, labels: {width: 120}, headerLabel: {height: 68, fontSize: 11, fontWeight: '800', color: L.mutedForeground, paddingTop: 8}, rowLabel: {height: 58, fontSize: 12, fontWeight: '700', color: L.foreground, paddingVertical: 10}, columns: {gap: 8}, column: {width: 160}, collegeName: {height: 68, fontSize: 15, fontWeight: '700', color: L.foreground}, value: {height: 58, fontSize: 13, color: L.mutedForeground, paddingVertical: 10}, score: {height: 58, fontSize: 13, color: L.mutedForeground, paddingVertical: 10}, scoreBar: {width: 22, borderRadius: 3, overflow: 'hidden'}, removeText: {color: T.trust, fontWeight: '700', marginTop: 6}, share: {minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: T.trust, alignItems: 'center', justifyContent: 'center', marginTop: 14}, shareText: {color: T.trust, fontWeight: '700'}, action: {height: 48, borderRadius: 14, backgroundColor: T.trust, justifyContent: 'center', alignItems: 'center', marginTop: 12}, actionText: {color: T.surface, fontWeight: '700'}});