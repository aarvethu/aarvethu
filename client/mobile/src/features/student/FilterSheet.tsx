import React from 'react';
import {Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View} from 'react-native';
import type {SearchFacetCount, SearchFilters} from './hooks';
import {useCollegeCategories, useCourseDefinitions, useSearchFacets, branchesForDegree, degreesIn} from './hooks';
import {ownershipDbValue} from '@mobile/lib/admissions-constants';
import {OWNERSHIP_TYPES} from '@mobile/lib/india';
import {T} from '@mobile/components/ui/tokens';

const COURSE_LEVELS = ['UG', 'PG', 'Diploma', 'PhD'] as const;
const FEE_MAX = 1000000;
const SORTS = [['relevance', 'Relevance'], ['rating', 'Rating'], ['fees_low', 'Fee: low to high'], ['fees_high', 'Fee: high to low'], ['placement', 'Placement rate'], ['score', 'AARVETHU Score']] as const;

type Props = {visible: boolean; filters: SearchFilters; onChange: (filters: SearchFilters) => void; onClose: () => void};
const update = (filters: SearchFilters, key: keyof SearchFilters, value: SearchFilters[keyof SearchFilters]) => ({...filters, [key]: value});
const countFor = (items: SearchFacetCount[] | undefined, value?: string) => items?.find(item => item.value === value)?.count;

function Chip({label, active, onPress, count}: {label: string; active: boolean; onPress: () => void; count?: number}) {
  return <Pressable onPress={onPress} style={[styles.option, active && styles.selected]}><Text style={[styles.optionText, active && styles.selectedText]}>{label}{typeof count === 'number' && !Number.isNaN(count) ? ` · ${count}` : ''}</Text></Pressable>;
}
function Row({label, children}: {label: string; children: React.ReactNode}) {
  return <View style={styles.row}><Text style={styles.rowLabel}>{label}</Text>{children}</View>;
}
function Toggle({label, value, onChange}: {label: string; value: boolean; onChange: (value: boolean) => void}) {
  return <View style={styles.toggle}><Text style={styles.label}>{label}</Text><Switch value={value} onValueChange={onChange} trackColor={{true: T.trust}}/></View>;
}

/** Mobile replacement for web search-filters.tsx — facet-counted selects bound to
 * the same /colleges/facets, /colleges/categories and /course-definitions the
 * web sidebar reads (migration 086 parity, count/filter rule §086). */
export function FilterSheet({visible, filters, onChange, onClose}: Props) {
  const {data: facets} = useSearchFacets();
  const {data: taxonomy} = useCourseDefinitions();
  const {data: categories} = useCollegeCategories();
  const definitions = taxonomy?.definitions || [];
  const degrees = degreesIn(definitions);
  const branches = branchesForDegree(definitions, filters.degree || '');
  const showCategories = (categories || []).slice(0, 4);
  const other = (categories || []).slice(4);
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.backdrop}><View style={styles.sheet}><ScrollView contentContainerStyle={styles.contents}><Text style={styles.title}>Filter colleges</Text>
    <Row label="Location"><View style={styles.chips}>{[...(facets?.states || [])].map(item => <Chip key={item.value} label={item.value} active={filters.state === item.value} count={item.count} onPress={() => onChange(update(filters, 'state', filters.state === item.value ? undefined : item.value))}/>)}</View></Row>
    <Row label="Yearly tuition">{filters.minFee !== undefined || filters.maxFee !== undefined ? <Text style={styles.hint}>Showing colleges between ₹{filters.minFee?.toLocaleString('en-IN') || '0'} and ₹{filters.maxFee?.toLocaleString('en-IN') || `${FEE_MAX.toLocaleString('en-IN')}+`}/year.</Text> : <Text style={styles.hint}>Up to ₹{FEE_MAX.toLocaleString('en-IN')}/year.</Text>}<View style={styles.feeRow}><TextInput style={styles.input} keyboardType="numeric" placeholder="Min (₹)" value={filters.minFee ? String(filters.minFee) : ''} onChangeText={value => onChange(update(filters, 'minFee', Number(value) > 0 ? Math.min(Number(value), FEE_MAX) : undefined))}/><TextInput style={styles.input} keyboardType="numeric" placeholder="Max (₹)" value={filters.maxFee ? String(filters.maxFee) : ''} onChangeText={value => {const n = Number(value); onChange(update(filters, 'maxFee', n > 0 ? Math.min(n, FEE_MAX) : undefined));}}/></View></Row>
    <Row label="Institution type"><View style={styles.chips}>{OWNERSHIP_TYPES.map(label => {const db = ownershipDbValue(label) || ''; return <Chip key={label} label={label} active={filters.ownership === db} count={countFor(facets?.ownership, db)} onPress={() => onChange(update(filters, 'ownership', filters.ownership === db ? undefined : db))}/>;})}</View></Row>
    <Row label="Course level"><View style={styles.chips}>{COURSE_LEVELS.map(level => <Chip key={level} label={level} active={filters.courseLevel === level.toLowerCase()} count={countFor(facets?.course_level, level.toLowerCase())} onPress={() => onChange(update(filters, 'courseLevel', filters.courseLevel === level.toLowerCase() ? undefined : level.toLowerCase()))}/>)}</View></Row>
    <Row label="Degree"><View style={styles.chips}>{degrees.map(degree => <Chip key={degree} label={degree} active={(filters.degree || '') === degree} count={countFor(facets?.degree, degree)} onPress={() => onChange({...filters, degree: (filters.degree || '') === degree ? undefined : degree, branch: undefined})}/>)}</View></Row>
    <Row label="Branch">{filters.degree ? <View style={styles.chips}>{branches.map(branch => <Chip key={branch} label={branch} active={(filters.branch || '') === branch} count={countFor(facets?.branch, branch)} onPress={() => onChange(update(filters, 'branch', (filters.branch || '') === branch ? undefined : branch))}/>)}</View> : <Text style={styles.hint}>Pick a degree to see branches.</Text>}</Row>
    {showCategories.length ? <Row label="Popular streams"><View style={styles.chips}>{showCategories.map(item => {const value = item.slug ?? item.category; return <Chip key={value} label={item.category} active={filters.category === value} count={item.count} onPress={() => onChange(update(filters, 'category', filters.category === value ? undefined : value))}/>;})}{other.length ? <Text style={styles.hint}>and {other.length} more</Text> : null}</View></Row> : null}
    <Row label="Sort"><View style={styles.chips}>{SORTS.map(([value, label]) => <Chip key={value} label={label} active={(filters.sort || 'relevance') === value} onPress={() => onChange(update(filters, 'sort', (filters.sort || 'relevance') === value ? undefined : value))}/>)}</View></Row>
    <Toggle label="Hostel available" value={!!filters.hostel} onChange={value => onChange(update(filters, 'hostel', value))}/>
    <Toggle label="Open admissions" value={!!filters.openOnly} onChange={value => onChange(update(filters, 'openOnly', value))}/>
    <Toggle label="Seats available" value={!!filters.availOnly} onChange={value => onChange(update(filters, 'availOnly', value))}/>
    <View style={styles.actions}><Pressable style={styles.clear} onPress={() => onChange({query: filters.query, limit: filters.limit})}><Text style={styles.clearText}>Clear filters</Text></Pressable><Pressable style={styles.done} onPress={onClose}><Text style={styles.doneText}>Show results</Text></Pressable></View>
  </ScrollView></View></View></Modal>;
}
const styles = StyleSheet.create({
  backdrop: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)'},
  sheet: {backgroundColor: T.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, maxHeight: '92%'},
  contents: {gap: 12, paddingBottom: 20},
  title: {fontSize: 22, fontWeight: '600', color: T.ink, marginBottom: 4},
  row: {gap: 6},
  rowLabel: {fontSize: 12, fontWeight: '700', color: T.body},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 7},
  option: {paddingHorizontal: 12, height: 36, borderRadius: 18, borderWidth: 1, borderColor: T.border, alignItems: 'center', justifyContent: 'center'},
  selected: {backgroundColor: 'rgba(0,82,204,0.08)', borderColor: T.trust},
  optionText: {fontSize: 12, color: T.body, fontWeight: '600'},
  selectedText: {color: T.trust},
  hint: {fontSize: 12, color: T.muted, fontStyle: 'italic'},
  feeRow: {flexDirection: 'row', gap: 10},
  input: {flex: 1, height: 44, borderColor: T.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, color: T.ink},
  toggle: {height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  label: {fontSize: 15, color: T.ink},
  actions: {flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 8},
  clear: {minHeight: 44, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: T.border, alignItems: 'center', justifyContent: 'center'},
  clearText: {color: T.trust, fontWeight: '700'},
  done: {flex: 1, minHeight: 44, borderRadius: 14, backgroundColor: T.action, alignItems: 'center', justifyContent: 'center'},
  doneText: {color: T.surface, fontWeight: '700'},
});