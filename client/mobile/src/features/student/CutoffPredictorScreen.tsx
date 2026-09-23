/** Published-cutoff comparison: client/web/src/app/cutoff-predictor/page.tsx. */
import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, TextInput} from 'react-native';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {useCollegeCutoffs, useStudentProfile} from './hooks';

export function cutoffVerdict(cutoff: string, score: number): 'above' | 'below' | 'unclear' {
  if (!/percentile|score|%|\bmark\b|aggregate/i.test(cutoff)) {return 'unclear';}
  const match = cutoff.match(/(\d+(?:\.\d+)?)/);
  if (!match || !Number.isFinite(score)) {return 'unclear';}
  return score >= Number(match[1]) ? 'above' : 'below';
}
export function CutoffPredictorScreen() {
  const {data, isLoading} = useCollegeCutoffs();
  const {data: profile} = useStudentProfile();
  const exams: string[] = [...new Set((data?.cutoffs || []).map((item: any) => item.entrance_exam).filter(Boolean))] as string[];
  const [exam, setExam] = useState('');
  const [score, setScore] = useState(profile?.profile?.academic?.marks || '');
  const [checked, setChecked] = useState(false);
  if (isLoading) {return <LuminaLoading/>;}
  const results = checked ? (data?.cutoffs || []).filter((item: any) => item.entrance_exam === exam) : [];
  return <LuminaScreen><SectionTitle>CUTOFF PREDICTOR</SectionTitle><Text style={styles.copy}>Compare your score with published college cutoffs. Results are indicative; no historical data is invented.</Text><LuminaCard><Text style={styles.label}>Entrance exam</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.options}>{exams.map(item => <Pressable key={item} style={[styles.option, exam === item && styles.selected]} onPress={() => {setExam(item); setChecked(false);}}><Text style={[styles.optionText, exam === item && styles.selectedText]}>{item}</Text></Pressable>)}</ScrollView><Text style={styles.label}>Your score or percentile</Text><TextInput style={styles.input} keyboardType="decimal-pad" placeholder="e.g. 82" value={score} onChangeText={value => {setScore(value); setChecked(false);}}/><Pressable style={styles.action} onPress={() => setChecked(true)} disabled={!exam || !score}><Text style={styles.actionText}>Check published cutoffs</Text></Pressable></LuminaCard>{checked ? results.length ? results.map((item: any) => {const verdict = cutoffVerdict(item.cutoff || '', Number(score)); return <LuminaCard key={item.college_id}><Text style={styles.title}>{item.name}</Text><Text style={styles.copy}>{item.city}, {item.state}</Text><LuminaBadge label={verdict === 'above' ? 'Above published threshold · indicative' : verdict === 'below' ? 'Below published threshold · indicative' : 'Published text needs manual review'} tone={verdict === 'above' ? 'success' : verdict === 'below' ? 'action' : 'neutral'}/><Text style={styles.copy}>Published: {item.cutoff || 'No numeric cutoff published'}</Text></LuminaCard>;}) : <LuminaEmpty title="No published cutoffs" body="Choose another exam or check again later."/> : null}</LuminaScreen>;
}
const styles = StyleSheet.create({title: {fontSize: 20, fontWeight: '600', color: L.foreground}, copy: {fontSize: 14, lineHeight: 21, color: L.mutedForeground, marginTop: 7}, label: {fontSize: 12, color: L.foreground, fontWeight: '700', marginTop: 10}, options: {gap: 8, paddingVertical: 10}, option: {height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: L.border, justifyContent: 'center'}, selected: {borderColor: T.trust, backgroundColor: 'rgba(0,82,204,0.08)'}, optionText: {color: L.mutedForeground}, selectedText: {color: T.trust}, input: {height: 48, borderWidth: 1, borderColor: L.border, borderRadius: 14, paddingHorizontal: 12, marginTop: 8, color: L.foreground}, action: {height: 48, backgroundColor: T.action, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginTop: 16}, actionText: {color: T.surface, fontWeight: '700'}});
