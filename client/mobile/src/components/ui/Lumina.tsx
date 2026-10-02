import React from 'react';
import {ScrollView, StyleSheet, Text, View, type ViewStyle} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BOTTOM_NAV, L} from './tokens';

export function LuminaScreen({children, scroll = true, dock = true}: {children: React.ReactNode; scroll?: boolean; dock?: boolean}) {
  const content = <View style={[styles.content, dock && {paddingBottom: BOTTOM_NAV + 28}]}>{children}</View>;
  return <SafeAreaView edges={['top']} style={styles.screen}>{scroll ? <ScrollView contentContainerStyle={styles.scroller}>{content}</ScrollView> : content}</SafeAreaView>;
}
export const LuminaCard = React.memo(function LuminaCard({children, style}: {children: React.ReactNode; style?: ViewStyle}) { return <View style={[styles.card, style]}>{children}</View>; });
export const LuminaBadge = React.memo(function LuminaBadge({label, tone = 'neutral'}: {label: string; tone?: 'neutral' | 'success' | 'action' | 'danger'}) { const palette = {neutral: [L.mutedForeground, L.muted], success: [L.success, 'hsla(142,76%,36%,0.12)'], action: [L.warning, 'hsla(47,96%,53%,0.16)'], danger: [L.destructive, 'hsla(0,84.2%,60.2%,0.12)']}[tone]; return <View style={[styles.badge, {backgroundColor: palette[1]}]}><Text style={[styles.badgeText, {color: palette[0]}]}>{label}</Text></View>; });
export function LuminaEmpty({title, body}: {title: string; body: string}) { return <LuminaCard style={styles.empty}><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.body}>{body}</Text></LuminaCard>; }
export function LuminaSkeleton({height = 120}: {height?: number}) {return <View style={{height, borderRadius: 24, backgroundColor: L.muted}}/>;}
export function LuminaLoading() { return <LuminaScreen><LuminaSkeleton height={140}/><LuminaSkeleton height={220}/><LuminaSkeleton height={120}/></LuminaScreen>; }
export const SectionTitle = React.memo(function SectionTitle({children}: {children: React.ReactNode}) { return <Text style={styles.section}>{children}</Text>; });
export const styles = StyleSheet.create({screen: {flex: 1, backgroundColor: L.background}, scroller: {flexGrow: 1}, content: {paddingHorizontal: 16, paddingTop: 12, gap: 16}, card: {backgroundColor: L.card, borderRadius: 32, padding: 20, shadowColor: L.foreground, shadowOpacity: 0.09, shadowRadius: 20, shadowOffset: {width: 0, height: 10}, elevation: 3}, badge: {alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5}, badgeText: {fontSize: 11, fontWeight: '700'}, section: {fontSize: 14, fontWeight: '800', letterSpacing: 1, color: L.mutedForeground}, body: {fontSize: 14, lineHeight: 21, color: L.mutedForeground}, empty: {alignItems: 'center', gap: 8, paddingVertical: 36}, emptyTitle: {fontSize: 20, fontWeight: '600', color: L.foreground}, loading: {flex: 1, alignItems: 'center', justifyContent: 'center'}});
