/** Compare picker: client/web/src/features/student/compare-picker.tsx. */
import React, {useDeferredValue, useState} from 'react';
import {Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {LuminaCard} from '@mobile/components/ui/Lumina';
import {T} from '@mobile/components/ui/tokens';
import {useColleges, useStudentProfile} from './hooks';

function Row({college, selected, onToggle}: {college: any; selected: boolean; onToggle: (id: string) => void}) {
  return <Pressable onPress={() => onToggle(college.id)}><LuminaCard style={styles.row}><View style={styles.rowCopy}><Text style={styles.name}>{college.name}</Text><Text style={styles.meta}>{college.city} · ★ {college.rating}</Text></View><Text style={styles.selection}>{selected ? 'Selected' : 'Add'}</Text></LuminaCard></Pressable>;
}
function Section({title, colleges, selected, onToggle}: {title: string; colleges: any[]; selected: string[]; onToggle: (id: string) => void}) {
  if (!colleges.length) {return null;}
  return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text>{colleges.map(college => <Row key={college.id} college={college} selected={selected.includes(college.id)} onToggle={onToggle}/>)}</View>;
}

export function ComparePicker({visible, selected, onToggle, onClose}: {visible: boolean; selected: string[]; onToggle: (id: string) => void; onClose: () => void}) {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const searching = deferred.trim().length >= 2;
  const {data: profile} = useStudentProfile();
  const {data: searchResults} = useColleges(searching ? {query: deferred, limit: 8} : {limit: 100});
  const savedIds = profile?.saved_colleges || [];
  const catalog = searchResults?.colleges || [];
  const savedResults = catalog.filter((college: any) => savedIds.includes(college.id));
  const firstChoice = catalog.find((college: any) => college.id === selected[0]);
  const sortedCatalog = [...catalog].sort((a, b) => b.rating - a.rating);
  const like = firstChoice ? sortedCatalog.filter(c => c.id !== firstChoice.id && (c.state === firstChoice.state || c.institution_type === firstChoice.institution_type)).slice(0, 8) : [];
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.backdrop}><View style={styles.sheet}>
    <Text style={styles.title}>Choose up to 5 colleges</Text>
    <TextInput style={styles.search} autoFocus placeholder="Search colleges…" value={query} onChangeText={setQuery}/>
    <ScrollView keyboardShouldPersistTaps="handled" style={{flex: 1}} contentContainerStyle={styles.contents}>
      {searching ? <Section title="Results" colleges={searchResults?.colleges || []} selected={selected} onToggle={onToggle}/>
        : <>
          <Section title="Saved colleges" colleges={savedResults} selected={selected} onToggle={onToggle}/>
          <Section title="Colleges like your first choice" colleges={like} selected={selected} onToggle={onToggle}/>
          <Section title="Popular verified colleges" colleges={sortedCatalog.slice(0, 8)} selected={selected} onToggle={onToggle}/>
        </>}
    </ScrollView>
    <Pressable style={styles.done} onPress={() => {setQuery(''); onClose();}}><Text style={styles.doneText}>Done</Text></Pressable>
  </View></View></Modal>;
}
const styles = StyleSheet.create({backdrop: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)'}, sheet: {maxHeight: '86%', backgroundColor: T.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 16, gap: 10}, title: {fontSize: 20, fontWeight: '600', color: T.ink}, search: {height: 46, borderRadius: 14, borderWidth: 1, borderColor: T.border, paddingHorizontal: 12, color: T.ink}, contents: {gap: 8, paddingBottom: 12}, section: {gap: 6}, sectionTitle: {fontSize: 12, fontWeight: '700', color: T.body, textTransform: 'uppercase', marginTop: 8}, row: {borderRadius: 18, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}, rowCopy: {flex: 1, paddingRight: 10}, name: {fontSize: 15, fontWeight: '600', color: T.ink}, meta: {fontSize: 12, color: T.body, marginTop: 3}, selection: {fontSize: 13, color: T.trust, fontWeight: '700'}, done: {minHeight: 46, borderRadius: 14, backgroundColor: T.action, alignItems: 'center', justifyContent: 'center'}, doneText: {color: T.surface, fontWeight: '700'}});