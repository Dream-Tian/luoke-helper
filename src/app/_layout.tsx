import React from 'react';
import '../reference-storage';
// 后台检查的 TaskManager.defineTask 必须在模块作用域执行，headless 启动时也要注册到。
import '../merchant-alert-background';
import { Stack } from 'expo-router';
import { useColorScheme, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../context/AppContext';
import { darkTheme, lightTheme, ThemeContext } from '../theme';

export default function RootLayout() {
  const scheme = useColorScheme();
  const theme = scheme === 'dark' ? darkTheme : lightTheme;
  return (
    <ThemeContext.Provider value={theme}>
      <SafeAreaProvider>
        <AppProvider>
          <StatusBar style={theme.dark ? 'light' : 'dark'} />
          <View style={{ flex: 1, backgroundColor: theme.colors.page }}>
            <Stack screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.colors.page },
              animation: 'slide_from_right',
            }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="accounts" />
              <Stack.Screen name="home" />
              <Stack.Screen name="egg-results" />
              <Stack.Screen name="egg-query" />
              <Stack.Screen name="player-card" />
              <Stack.Screen name="egg-history" />
              <Stack.Screen name="size-guide" />
              <Stack.Screen name="breed-results" />
              <Stack.Screen name="collection" />
              <Stack.Screen name="glass-colors" />
              <Stack.Screen name="profile-snapshot" />
              <Stack.Screen name="shiny-eggs" options={{ animation: 'fade' }} />
              <Stack.Screen name="shiny-egg-timeline" />
              <Stack.Screen name="shiny-egg-snapshot" />
              <Stack.Screen name="glass-stats" options={{ animation: 'fade' }} />
              <Stack.Screen name="glass-snapshot" />
              <Stack.Screen name="news" />
              <Stack.Screen name="redeem-codes" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="merchant-history" options={{ animation: 'fade' }} />
            </Stack>
          </View>
        </AppProvider>
      </SafeAreaProvider>
    </ThemeContext.Provider>
  );
}
