import React from 'react';
import {Button, StyleSheet, Text, View} from 'react-native';
import {T} from '@mobile/components/ui/tokens';

export function CompareTray({count, onCompare, onPick}: {count: number; onCompare: () => void; onPick: () => void}) {return <View style={styles.root}><Text style={styles.text}>{count}/5 selected</Text><Button title="Choose colleges" onPress={onPick}/><Button title="Compare now" onPress={onCompare} disabled={count < 2}/></View>;}
const styles = StyleSheet.create({root: {minHeight: 64, backgroundColor: T.surface, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderColor: T.border}, text: {fontSize: 12, color: T.body, marginRight: 'auto'}});
