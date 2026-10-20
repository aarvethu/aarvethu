import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {T} from './tokens';
import {useQuery} from '@tanstack/react-query';
import {request} from '@mobile/lib/request';
import {realtimeHealthy} from '@mobile/lib/realtime';

/** Shared student shell header. Navigation ownership remains with RootNavigator. */
export function Header({onMenu, onNotifications}: {onMenu: () => void; onNotifications: () => void}) {
  // Poll fallback mirrors the web useUnread(): live WS invalidations drive the
  // count when connected, and the 15s poll covers a down gateway.
  const {data} = useQuery({queryKey: ['notifications-unread'], queryFn: () => request<{unread: number}>('/notifications/unread'), refetchInterval: () => realtimeHealthy() ? false : 15_000});
  const unread = data?.unread || 0;
  return <View style={styles.root}><Pressable accessibilityRole="button" accessibilityLabel="Open navigation" onPress={onMenu} style={styles.menu}><Text style={styles.menuText}>☰</Text></Pressable><Text style={styles.brand}>AARVETHU</Text><Pressable accessibilityRole="button" accessibilityLabel="Open notifications" onPress={onNotifications} style={styles.bell}><Text style={styles.menuText}>◉</Text>{unread ? <View style={styles.dot}><Text style={styles.dotText}>{unread > 9 ? '9+' : unread}</Text></View> : null}</Pressable></View>;
}
const styles = StyleSheet.create({root: {height: 56, paddingHorizontal: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', backgroundColor: T.surface}, brand: {fontSize: 15, fontWeight: '800', letterSpacing: 1.5, color: T.trust}, menu: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center'}, bell: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center'}, menuText: {fontSize: 20, color: T.ink}, dot: {position: 'absolute', top: 3, right: 2, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: T.action, alignItems: 'center', justifyContent: 'center'}, dotText: {fontSize: 9, color: T.surface, fontWeight: '700'}});
