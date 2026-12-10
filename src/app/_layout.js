import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { DataProvider, useData } from '../lib/store';
import { C } from '../components/ui';

function Screens() {
  const { data } = useData();
  if (!data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
        <ActivityIndicator size="large" color={C.primary} />
      </View>
    );
  }
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: C.primary },
        headerTintColor: '#fff',
        headerTitleStyle: { fontSize: 21, fontWeight: '700' },
        contentStyle: { backgroundColor: C.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Hisaab Book' }} />
      <Stack.Screen name="ledger/[id]" options={{ title: '' }} />
      <Stack.Screen name="entry" options={{ title: 'Entry' }} />
      <Stack.Screen name="ledger-edit" options={{ title: 'Account' }} />
      <Stack.Screen name="backup" options={{ title: 'Excel & Backup' }} />
      <Stack.Screen name="trash" options={{ title: 'Recently deleted' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <KeyboardProvider>
      <DataProvider>
        <StatusBar style="light" />
        <Screens />
      </DataProvider>
    </KeyboardProvider>
  );
}
