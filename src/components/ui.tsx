import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { router, usePathname } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadows } from '../theme';

export function Page({ children }: React.PropsWithChildren) {
  return <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>{children}</SafeAreaView>;
}

export function Panel({ children, style }: React.PropsWithChildren<{ style?: object }>) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function SectionTitle({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
    </View>
  );
}

export function ActionButton({
  title,
  onPress,
  tone = 'purple',
  disabled = false,
  compact = false,
}: {
  title: string;
  onPress: () => void;
  tone?: 'purple' | 'soft' | 'quiet';
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        compact && styles.actionButtonCompact,
        tone === 'purple' && styles.actionPurple,
        tone === 'soft' && styles.actionSoft,
        tone === 'quiet' && styles.actionQuiet,
        disabled && styles.actionDisabled,
        pressed && !disabled && styles.actionPressed,
      ]}>
      <Text style={[styles.actionText, tone === 'purple' && styles.actionTextLight]}>{title}</Text>
    </Pressable>
  );
}

export function PageHeader({ title, back = false, onSettings, compactSettings = false }: { title: string; back?: boolean; onSettings?: () => void; compactSettings?: boolean }) {
  // 深链或冷启动直接落在该页时，导航栈里没有上一页，router.back() 会变成静默空操作，表现为“返回按钮点不动”。兜底回首页。
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <View style={styles.pageHeader}>
      {back ? (
        <Pressable accessibilityRole="button" accessibilityLabel="返回" hitSlop={8} onPress={goBack} style={styles.backButton}>
          <Svg width={20} height={20} viewBox="0 0 20 20" pointerEvents="none">
            <Path d="m12.5 4.5-5 5.5 5 5.5" fill="none" stroke={colors.primaryDark} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
      ) : (
        <View style={styles.headerSpacer} />
      )}
      <Text style={styles.brandTitle} numberOfLines={1}>{title}</Text>
      {onSettings ? (
        <View style={styles.headerActionSlot}>
          <Pressable accessibilityRole="button" accessibilityLabel="账号设置" onPress={onSettings} hitSlop={8} style={[styles.settingsButton, compactSettings && styles.settingsButtonCompact]}>
            <Svg width={compactSettings ? 18 : 22} height={8} viewBox="0 0 22 8" pointerEvents="none">
              <Circle cx={3} cy={4} r={2} fill={colors.primaryDark} />
              <Circle cx={11} cy={4} r={2} fill={colors.primaryDark} />
              <Circle cx={19} cy={4} r={2} fill={colors.primaryDark} />
            </Svg>
          </Pressable>
        </View>
      ) : <View style={styles.headerSpacer} />}
    </View>
  );
}

export function HomeFeatureIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessibilityLabel="家园信息">
      <Path d="m3.5 13.6 12.4-10 12.6 10" fill="none" stroke={colors.primaryDark} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M6.5 12.9v14.3c0 .8.6 1.4 1.4 1.4h16.1c.8 0 1.4-.6 1.4-1.4V12.9L15.9 6 6.5 12.9Z" fill={colors.primaryDark} stroke={colors.primaryDark} strokeWidth={1.3} strokeLinejoin="round" />
      <Path d="M12.9 28.6v-8.1a3 3 0 0 1 6 0v8.1M9.4 15.1h3v3.1h-3zM19.5 15.1h3v3.1h-3z" fill={colors.primaryPale} stroke={colors.primaryPale} strokeWidth={1.2} strokeLinejoin="round" />
      <Path d="M22.8 5.7v5.2l3.5 2.8V5.7z" fill={colors.primaryDark} />
      <Path d="M22.2 5.4h4.8" fill="none" stroke={colors.primaryDark} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={9.1} cy={23.6} r={.8} fill={colors.primaryPale} />
    </Svg>
  );
}

export function ChevronRight({ size = 16, color = colors.muted }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" pointerEvents="none">
      <Path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function EggGlyph({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" pointerEvents="none">
      <Path d="M20 5.5c6.8 0 12.5 10.4 12.5 17.6 0 6.9-5.6 11.4-12.5 11.4S7.5 30 7.5 23.1C7.5 15.9 13.2 5.5 20 5.5Z" fill={colors.primarySoft} stroke={colors.primaryDark} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M14.5 23.5c.3 2.6 2 4.6 4.4 5.3" fill="none" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M24.6 10.2c1.8 2.3 3.1 5 3.8 7.6" fill="none" stroke="#d2e3f3" strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

function TabIcon({ name, active }: { name: 'home' | 'mine'; active: boolean }) {
  const color = active ? colors.primary : colors.muted;
  const fill = active ? '#dce9f6' : colors.surfaceMuted;
  return (
    <Svg width={23} height={23} viewBox="0 0 28 28">
      {name === 'home' ? (
        <>
          <Path d="M6 11.4V21a2.2 2.2 0 0 0 2.2 2.2h11.6A2.2 2.2 0 0 0 22 21v-9.6L14 4.6Z" fill={fill} stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
          <Path d="m3.4 12.5 9.2-7.7a2.2 2.2 0 0 1 2.8 0l9.2 7.7" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M11.2 23.2v-5a2.8 2.8 0 0 1 5.6 0v5" fill="#fff" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
          <Rect x={11.7} y={9.5} width={4.6} height={3.4} rx={1.1} fill={color} />
        </>
      ) : (
        <>
          <Rect x={3.8} y={5.4} width={20.4} height={17.2} rx={4.6} fill={fill} stroke={color} strokeWidth={1.9} />
          <Circle cx={10} cy={11.2} r={2.4} fill={color} />
          <Path d="M6.7 18v-.5a3.3 3.3 0 0 1 6.6 0v.5Z" fill={color} />
          <Path d="M17 10.8h3.5M17 15h3.5M17 19.2h2" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}
export function AppTabBar({ tabNavigation }: { tabNavigation?: BottomTabBarProps }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const selectedRoute = tabNavigation?.state.routes[tabNavigation.state.index]?.name;
  const homeActive = tabNavigation ? selectedRoute === 'index' : pathname === '/' || pathname === '/home' || pathname === '/home-scene' || pathname === '/egg-results' || pathname === '/world';
  const mineActive = tabNavigation ? selectedRoute === 'mine' : pathname === '/mine';
  const goToTab = (name: 'index' | 'mine') => {
    if (tabNavigation) {
      const route = tabNavigation.state.routes.find((route) => route.name === name);
      if (!route) return;
      const event = tabNavigation.navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (selectedRoute !== name && !event.defaultPrevented) tabNavigation.navigation.navigate(name);
      return;
    }
    const destination = name === 'index' ? '/' : '/mine';
    if (pathname !== destination) router.navigate(destination);
  };
  const tabs = [
    { label: '首页', name: 'home' as const, active: homeActive, onPress: () => goToTab('index') },
    { label: '我的', name: 'mine' as const, active: mineActive, onPress: () => goToTab('mine') },
  ];
  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 5) }]}>
      {tabs.map((tab) => (
        <Pressable
          key={tab.label}
          accessibilityRole="button"
          accessibilityState={{ selected: Boolean(tab.active) }}
          onPress={tab.onPress}
          style={styles.tabItem}>
          <View pointerEvents="none" style={[styles.tabHighlight, !tab.active && styles.tabHighlightHidden]} />
          <TabIcon name={tab.name} active={Boolean(tab.active)} />
          <Text style={[styles.tabText, tab.active && styles.tabTextActive]}>{tab.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  panel: { backgroundColor: colors.card, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.lineSoft, ...shadows.card },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  sectionDetail: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  actionButton: { minHeight: 44, borderRadius: 12, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  actionButtonCompact: { minHeight: 36, borderRadius: 10, paddingHorizontal: 12 },
  actionPurple: { backgroundColor: colors.primary },
  actionSoft: { backgroundColor: colors.primarySoft },
  actionQuiet: { backgroundColor: colors.surfaceMuted },
  actionDisabled: { opacity: 0.48 },
  actionPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  actionText: { color: colors.primaryDark, fontSize: 13, fontWeight: '800' },
  actionTextLight: { color: '#fff', fontSize: 14 },
  pageHeader: { minHeight: 49, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandTitle: { flex: 1, color: colors.ink, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  headerSpacer: { width: 34 },
  headerActionSlot: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  backButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  settingsButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  settingsButtonCompact: { width: 28, height: 28, borderRadius: 14 },
  tabBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.line, paddingTop: 3, paddingBottom: 0, minHeight: 44 },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1, minHeight: 34, marginHorizontal: 14, borderRadius: 12, overflow: 'hidden' },
  tabHighlight: { ...StyleSheet.absoluteFill, borderRadius: 12, backgroundColor: colors.primarySoft },
  tabHighlightHidden: { opacity: 0 },
  tabText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  tabTextActive: { color: colors.primaryDark, fontWeight: '900' },
});
