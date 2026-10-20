/** Published-cutoff comparison: client/web/src/app/cutoff-predictor/page.tsx. */
import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, TextInput} from 'react-native';
import {LuminaBadge, LuminaCard, LuminaEmpty, LuminaLoading, LuminaScreen, SectionTitle} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {useCollegeCutoffs, useStudentProfile} from './hooks';

// Ported verbatim from web cutoff-predictor/page.tsx: a numeric threshold like
// "82", "82+", "≥ 75", "60%" parses; a rank ("rank 1200") never does.
export function parseThreshold(text: string): number | null {
  if (!text) return null;
  const m = text.match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return parseFloat(m[1]);
}
export function isScoreBased(text: string): boolean {
  return /percentile|score|%|\bmark\b|aggregate/i.test(text);
}
export function cutoffVerdict(cutoff: string, score: number): 'above' | 'below' | 'unclear' {
  const numeric = score;
  const threshold = parseThreshold(cutoff);
  // A rank threshold ("KCET rank 1200") is not a score scale: no verdict is ever
  // invented from it (isScoreBased guard, matching the web's parse pair).
  if (!Number.isFinite(numeric) || threshold === null || !isScoreBased(cutoff)) {return 'unclear';}
  return numeric >= threshold ? 'above' : 'below';
}

export function CutoffPredictorScreen() {
  const {data, isLoading} = useCollegeCutoffs();
  const {data: profile} = useStudentProfile();
  const exams: string[] = [...new Set((data?.cutoffs || []).map((item: any) => item.entrance_exam).filter(Boolean))].sort() as string[];
  const prefilledScore = profile?.profile?.academic?.marks || '';
  const [exam, setExam] = useState('');
  const [score, setScore] = useState(prefilledScore);
  const [checked, setChecked] = useState(false);
  if (isLoading) {return <LuminaLoading/>;}
  const results = checked
    ? (data?.cutoffs || [])
        .filter((item: any) => item.entrance_exam === exam)
        .map((item: any) => ({c: item, threshold: parseThreshold(item.cutoff || ''), verdict: cutoffVerdict(item.cutoff || '', Number(score))}))
    : [];
  return <LuminaScreen>
    <SectionTitle>CUTOFF PREDICTOR</SectionTitle>
    <Text style={styles.copy}>Compare your score against colleges' published cutoffs. Any match is indicative only — the data comes from what colleges publish, not a statistical model; a rank ("rank 1200") never gets an invented verdict.</Text>
    <LuminaCard>
      <Text style={styles.label}>Entrance exam</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.options}>{exams.map(item => <Pressable key={item} style={[styles.option, exam === item && styles.selected]} onPress={() => {setExam(item); setChecked(false);}}><Text style={[styles.optionText, exam === item && styles.selectedText]}>{item}</Text></Pressable>)}</ScrollView>
      <Text style={styles.label}>Your score or percentile</Text>
      <TextInput style={styles.input} keyboardType="decimal-pad" placeholder={prefilledScore ? `Prefilled: ${prefilledScore}` : 'e.g. 82'} value={score} onChangeText={value => {setScore(value); setChecked(false);}}/>
      {(profile?.profile?.academic?.twelfth || prefilledScore) ? <Text style={styles.meta}>Your 12th result: {profile?.profile?.academic?.twelfth || '—'}{prefilledScore ? ` · saved score: ${prefilledScore}` : ''}</Text> : null}
      <Pressable style={styles.action} onPress={() => setChecked(true)} disabled={!exam}><Text style={styles.actionText}>Check published cutoffs</Text></Pressable>
    </LuminaCard>
    {checked ? (results.length ? results.map(({c, verdict}: any) => <LuminaCard key={c.college_id}>
      <Text style={styles.title}>{c.name}</Text>
      <Text style={styles.copy}>{c.city}, {c.state}</Text>
      {verdict !== 'unclear' ? <LuminaBadge label={verdict === 'above' ? 'Likely above · indicative' : 'Below cutoff · indicative'} tone={verdict === 'above' ? 'success' : 'danger'}/> : <Text style={styles.copy}>Indicative — this cutoff is not a simple score threshold, so no verdict is shown. Refer to the college's published text.</Text>}
      <Text style={styles.copy}>Published: {c.cutoff || 'No published cutoff text'}{c.merit_criteria ? ` · ${c.merit_criteria}` : ''}</Text>
    </LuminaCard>) : <LuminaEmpty title="No published cutoffs" body="Choose another exam or check again later."/>) : null}
    <Text style={styles.meta}>Results are indicative, based on college-published cutoff text only.</Text>
  </LuminaScreen>;
}
const styles = StyleSheet.create({
  title: {fontSize: 20, fontWeight: '600', color: L.foreground},
  copy: {fontSize: 14, lineHeight: 21, color: L.mutedForeground, marginTop: 7},
  label: {fontSize: 12, color: L.foreground, fontWeight: '700', marginTop: 10},
  options: {gap: 8, paddingVertical: 10},
  option: {height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: L.border, justifyContent: 'center'},
  selected: {borderColor: T.trust, backgroundColor: 'rgba(0,82,204,0.08)'},
  optionText: {color: L.mutedForeground},
  selectedText: {color: T.trust},
  input: {height: 48, borderWidth: 1, borderColor: L.border, borderRadius: 14, paddingHorizontal: 12, marginTop: 8, color: L.foreground},
  action: {height: 48, backgroundColor: T.action, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginTop: 16},
  actionText: {color: T.surface, fontWeight: '700'},
  meta: {fontSize: 11, color: L.mutedForeground, marginVertical: 8},
});