import React from 'react';
import '../reference-storage';
import { Stack } from 'expo-router';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccountModal } from '../components/AccountModal';
import { AppProvider } from '../context/AppContext';
import { colors } from '../theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <View style={{ flex: 1, backgroundColor: colors.page }}>
          <Stack screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.page },
            animation: 'slide_from_right',
          }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="home" />
            <Stack.Screen name="home-scene" />
            <Stack.Screen name="world" />
            <Stack.Screen name="egg-results" />
            <Stack.Screen name="breed-results" />
            <Stack.Screen name="collection" />
            <Stack.Screen name="shiny-eggs" />
            <Stack.Screen name="glass-stats" />
            <Stack.Screen name="news" />
          </Stack>
          <AccountModal />
        </View>
      </AppProvider>
    </SafeAreaProvider>
  );
}
