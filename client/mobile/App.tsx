import 'react-native-gesture-handler';
import React from 'react';
import {StatusBar} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {QueryClientProvider} from '@tanstack/react-query';
import {RootNavigator} from '@mobile/app/RootNavigator';
import {AuthProvider} from '@mobile/lib/auth';
import {queryClient} from '@mobile/lib/queryClient';

export default function App(): React.JSX.Element {
  return <GestureHandlerRootView style={{flex: 1}}><SafeAreaProvider><QueryClientProvider client={queryClient}><AuthProvider><StatusBar barStyle="dark-content" /><RootNavigator /></AuthProvider></QueryClientProvider></SafeAreaProvider></GestureHandlerRootView>;
}
