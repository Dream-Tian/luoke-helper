import React from 'react';
import { Tabs } from 'expo-router';
import { AppTabBar } from '../../components/ui';
import { colors } from '../../theme';

export default function MainTabsLayout() {
  return (
    <Tabs
      initialRouteName="index"
      backBehavior="firstRoute"
      detachInactiveScreens={false}
      tabBar={(props) => <AppTabBar tabNavigation={props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
        lazy: false,
        freezeOnBlur: false,
        sceneStyle: { backgroundColor: colors.page },
      }}>
      <Tabs.Screen name="index" options={{ title: '首页' }} />
      <Tabs.Screen name="mine" options={{ title: '我的' }} />
    </Tabs>
  );
}
