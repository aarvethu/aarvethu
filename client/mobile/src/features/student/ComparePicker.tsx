import React from 'react';
import {Button, Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import {LuminaCard} from '@mobile/components/ui/Lumina';
import {T} from '@mobile/components/ui/tokens';

export function ComparePicker({visible, colleges, selected, onToggle, onClose}: {visible: boolean; colleges: any[]; selected: string[]; onToggle: (id: string) => void; onClose: () => void}) {
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.backdrop}><View style={styles.sheet}><Text style={styles.title}>Choose up to 5 colleges</Text>{colleges.map(college => <Pressable key={college.id} onPress={() => onToggle(college.id)}><LuminaCard style={styles.row}><View><Text style={styles.name}>{college.name}</Text><Text style={styles.meta}>{college.city} · ★ {college.rating}</Text></View><Text style={styles.selection}>{selected.includes(college.id) ? 'Selected' : 'Add'}</Text></LuminaCard></Pressable>)}<Button title="Done" onPress={onClose}/></View></View></Modal>;
}
const styles = StyleSheet.create({backdrop: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)'}, sheet: {maxHeight: '80%', backgroundColor: T.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 16, gap: 10}, title: {fontSize: 20, fontWeight: '600', color: T.ink}, row: {borderRadius: 18, padding: 14, flexDirection: 'row', justifyContent: 'space-between'}, name: {fontSize: 15, fontWeight: '600', color: T.ink}, meta: {fontSize: 12, color: T.body, marginTop: 3}, selection: {fontSize: 13, color: T.trust, fontWeight: '700'}});
