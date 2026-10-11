/** Student-only shell: nav-config.ts STUDENT_SHELL and STUDENT_BOTTOM_TABS. */
import React, {useEffect} from 'react';
import {ActivityIndicator, StyleSheet, Text, View} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createDrawerNavigator, DrawerContentScrollView, DrawerItem} from '@react-navigation/drawer';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAuth} from '@mobile/lib/auth';
import {connectRealtime, disconnectRealtime} from '@mobile/lib/realtime';
import {linking} from './linking';
import {SHELL_BLUE, T} from '@mobile/components/ui/tokens';
import {Header} from '@mobile/components/ui/Header';
import {ChatScreen, ChatsScreen, GuidelinesScreen, NotificationsScreen, SavedCollegesScreen} from '@mobile/features/student/screens';
import {ApplyScreen} from '@mobile/features/student/ApplyWizardScreen';
import {ProfileScreen} from '@mobile/features/student/ProfileScreen';
import {CompareScreen} from '@mobile/features/student/CompareScreen';
import {SearchScreen} from '@mobile/features/student/SearchScreen';
import {ApplicationsScreen} from '@mobile/features/student/ApplicationsScreen';
import {CollegeProfileScreen} from '@mobile/features/student/CollegeProfileScreen';
import {DashboardScreen} from '@mobile/features/student/DashboardScreen';
import {CutoffPredictorScreen} from '@mobile/features/student/CutoffPredictorScreen';
import {GuidesScreen} from '@mobile/features/student/GuidesScreen';
import {LoginScreen, VerifyMobileScreen} from '@mobile/features/student/auth-screens';

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const Drawer = createDrawerNavigator();
const primary = [['Home', 'Dashboard', '⌂'], ['Search', 'Search', '⌕'], ['Compare', 'Compare', '▤'], ['Applications', 'Applications', '▣'], ['Profile', 'Profile', '◉']] as const;
const secondary = [['CutoffPredictor', 'Cutoff Predictor', '↗'], ['SavedColleges', 'Saved Colleges', '♡'], ['Guides', 'Student Guide', '♧'], ['Guidelines', 'Support Guidelines', 'ⓘ']] as const;

function StudentTabs() {
  const insets = useSafeAreaInsets();
  return <Tabs.Navigator screenOptions={({route}) => ({headerShown: false, tabBarActiveTintColor: T.trust, tabBarInactiveTintColor: T.muted, tabBarStyle: {height: 56 + insets.bottom, paddingBottom: insets.bottom, backgroundColor: T.surface}, tabBarLabelStyle: {fontSize: 10, fontWeight: '600'}, tabBarIcon: ({focused}) => <View style={[styles.tabIcon, focused && styles.activeTab]}><Text style={[styles.tabGlyph, focused && styles.activeGlyph]}>{primary.find(item => item[0] === route.name)?.[2]}</Text></View>})}>
    <Tabs.Screen name="Home" component={DashboardScreen}/>
    <Tabs.Screen name="Search" component={SearchScreen}/>
    <Tabs.Screen name="Compare" component={CompareScreen}/>
    <Tabs.Screen name="Applications" component={ApplicationsScreen}/>
    <Tabs.Screen name="Profile" component={ProfileScreen}/>
  </Tabs.Navigator>;
}
function Menu(props: any) {
  const {logout} = useAuth();
  return <DrawerContentScrollView {...props} contentContainerStyle={styles.drawer}><Text style={styles.drawerBrand}>AARVETHU</Text><Text style={styles.drawerRole}>Student portal</Text>{primary.map(([route, label, icon]) => <DrawerItem key={route} label={`${icon}  ${label}`} onPress={() => props.navigation.navigate('StudentPortal', {screen: route})} activeTintColor={T.trust} activeBackgroundColor={SHELL_BLUE.soft} labelStyle={styles.drawerLabel}/>)}{secondary.map(([route, label, icon]) => <DrawerItem key={route} label={`${icon}  ${label}`} onPress={() => props.navigation.navigate(route)} activeTintColor={T.trust} activeBackgroundColor={SHELL_BLUE.soft} labelStyle={styles.drawerLabel}/>)}<DrawerItem label="⇥  Log out" onPress={() => {void logout();}} labelStyle={styles.drawerLabel}/></DrawerContentScrollView>;
}
function StudentDrawer() {
  return <Drawer.Navigator drawerContent={props => <Menu {...props}/>} screenOptions={({navigation}) => ({header: () => <Header onMenu={() => navigation.toggleDrawer()} onNotifications={() => navigation.navigate('Notifications')}/>, drawerStyle: {backgroundColor: SHELL_BLUE.backdrop}, drawerActiveTintColor: T.trust})}>
    <Drawer.Screen name="StudentPortal" component={StudentTabs} options={{title: 'Dashboard'}}/>
    <Drawer.Screen name="CutoffPredictor" component={CutoffPredictorScreen} options={{title: 'Cutoff Predictor'}}/>
    <Drawer.Screen name="SavedColleges" component={SavedCollegesScreen} options={{title: 'Saved Colleges'}}/>
    <Drawer.Screen name="Guides" component={GuidesScreen} options={{title: 'Student Guide'}}/>
    <Drawer.Screen name="Notifications" component={NotificationsScreen}/>
    <Drawer.Screen name="Chats" component={ChatsScreen}/>
    <Drawer.Screen name="Guidelines" component={GuidelinesScreen} options={{title: 'Support Guidelines'}}/>
  </Drawer.Navigator>;
}
function StudentStack() {return <Stack.Navigator><Stack.Screen name="Portal" component={StudentDrawer} options={{headerShown: false}}/><Stack.Screen name="CollegeProfile" component={CollegeProfileScreen} options={{title: 'College profile'}}/><Stack.Screen name="Apply" component={ApplyScreen} options={{title: 'Apply'}}/><Stack.Screen name="Chat" component={ChatScreen} options={({route}: any) => ({title: route.params.title})}/></Stack.Navigator>;}
function AuthStack() {return <Stack.Navigator screenOptions={{headerShown: false}}><Stack.Screen name="Login" component={LoginScreen}/></Stack.Navigator>;}
// A logged-in student whose mobile is not yet verified is held at the gate —
// mirrors the web /verify-mobile route (428 gate).
function VerifyMobileStack() {return <Stack.Navigator screenOptions={{headerShown: false}}><Stack.Screen name="VerifyMobile" component={VerifyMobileScreen}/></Stack.Navigator>;}
export function RootNavigator() {const {user, loading} = useAuth(); useEffect(() => {if (user && !user.needs_mobile_verification) {connectRealtime();} else {disconnectRealtime();} return disconnectRealtime;}, [user]); if (loading) {return <View style={styles.loading}><ActivityIndicator color={T.trust}/></View>;} const view = !user ? <AuthStack/> : user.needs_mobile_verification ? <VerifyMobileStack/> : <StudentStack/>; return <NavigationContainer linking={linking}>{view}</NavigationContainer>;}
const styles = StyleSheet.create({loading: {flex: 1, justifyContent: 'center'}, tabIcon: {minWidth: 34, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center'}, activeTab: {backgroundColor: SHELL_BLUE.soft}, tabGlyph: {fontSize: 21, color: T.muted}, activeGlyph: {color: T.trust}, drawer: {flexGrow: 1, backgroundColor: SHELL_BLUE.backdrop, paddingTop: 18}, drawerBrand: {fontSize: 18, color: T.trust, fontWeight: '800', letterSpacing: 1.2, marginHorizontal: 22}, drawerRole: {fontSize: 12, color: T.body, marginHorizontal: 22, marginTop: 4, marginBottom: 16}, drawerLabel: {fontSize: 14, fontWeight: '600', color: T.ink}});
