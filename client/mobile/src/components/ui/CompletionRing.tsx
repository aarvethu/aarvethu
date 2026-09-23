import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {T} from './tokens';

export function CompletionRing({value}: {value: number}) {return <View accessibilityLabel={`Profile completion ${value}%`} style={styles.ring}><Text style={styles.value}>{value}%</Text><Text style={styles.label}>complete</Text></View>;}
const styles = StyleSheet.create({ring: {width: 76, height: 76, borderRadius: 38, borderWidth: 6, borderColor: T.trust, alignItems: 'center', justifyContent: 'center'}, value: {fontSize: 17, fontWeight: '700', color: T.ink}, label: {fontSize: 9, color: T.body}});
