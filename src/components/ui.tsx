import React from 'react';
import { Pressable, StyleSheet, StyleProp, Text, View, ViewStyle } from 'react-native';
import { router, usePathname } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, radius, Theme, useThemedStyles } from '../theme';
import { BackChevron, MoreDots, TabHomeIcon, TabMineIcon } from './icons';

// 共享 UI 组件：全部走主题 token，页面不要在这里之外重复定义同类组件。
export { ChevronRight, EggGlyph } from './icons';
export { HomeIcon as HomeFeatureIcon } from './icons';

export function Page({ children }: React.PropsWithChildren) {
  const styles = useThemedStyles(makeStyles);
  return <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>{children}</SafeAreaView>;
}

export function Panel({ children, style, variant = 'default' }: React.PropsWithChildren<{
  style?: object;
  variant?: 'default' | 'hero' | 'sunken';
}>) {
  const styles = useThemedStyles(makeStyles);
  return <View style={[styles.panel, variant === 'hero' && styles.panelHero, variant === 'sunken' && styles.panelSunken, style]}>{children}</View>;
}

export function SectionTitle({ title, detail, action }: { title: string; detail?: string; action?: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.sectionTitleRow}>
      <View style={styles.sectionLabel}>
        <View style={styles.sectionMark} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      </View>
      {detail || action ? (
        <View style={styles.sectionTitleAction}>
          {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
          {action}
        </View>
      ) : null}
    </View>
  );
}

export function ActionButton({
  title,
  onPress,
  tone = 'primary',
  disabled = false,
  compact = false,
}: {
  title: string;
  onPress: () => void;
  tone?: 'primary' | 'purple' | 'soft' | 'quiet';
  disabled?: boolean;
  compact?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const primary = tone === 'primary' || tone === 'purple';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        compact && styles.actionButtonCompact,
        primary && styles.actionPrimary,
        tone === 'soft' && styles.actionSoft,
        tone === 'quiet' && styles.actionQuiet,
        disabled && styles.actionDisabled,
        pressed && !disabled && (primary ? styles.actionPrimaryPressed : styles.actionPressed),
      ]}>
      <Text style={[styles.actionText, primary && styles.actionTextLight]}>{title}</Text>
    </Pressable>
  );
}

export function PageHeader({ title, back = false, onSettings, compactSettings = false, action }: { title: string; back?: boolean; onSettings?: () => void; compactSettings?: boolean; action?: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  // 深链或冷启动直接落在该页时，导航栈里没有上一页，router.back() 会变成静默空操作，表现为“返回按钮点不动”。兜底回首页。
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <View style={styles.pageHeader}>
      {back ? (
        <Pressable accessibilityRole="button" accessibilityLabel="返回" hitSlop={8} onPress={goBack} style={styles.backButton}>
          <BackChevron size={20} />
        </Pressable>
      ) : null}
      <Text accessibilityRole="header" style={styles.brandTitle} numberOfLines={1}>{title}</Text>
      {onSettings ? (
        <View style={styles.headerActionSlot}>
          <Pressable accessibilityRole="button" accessibilityLabel="账号设置" onPress={onSettings} hitSlop={8} style={[styles.settingsButton, compactSettings && styles.settingsButtonCompact]}>
            <MoreDots size={compactSettings ? 18 : 22} compact={compactSettings} />
          </Pressable>
        </View>
      ) : action ? (
        <View style={styles.headerActionSlot}>{action}</View>
      ) : null}
    </View>
  );
}

export function Chip({ label, selected = false, onPress, disabled = false, tone = 'primary' }: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'mint' | 'rose';
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        selected && styles.chipSelected,
        selected && tone === 'mint' && styles.chipSelectedMint,
        selected && tone === 'rose' && styles.chipSelectedRose,
        disabled && styles.chipDisabled,
      ]}>
      <Text style={[
        styles.chipText,
        selected && styles.chipTextSelected,
        selected && tone === 'mint' && styles.chipTextMint,
        selected && tone === 'rose' && styles.chipTextRose,
      ]}>{label}</Text>
    </Pressable>
  );
}

export function EmptyState({ icon, title, hint, action }: {
  icon?: React.ReactNode;
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.empty}>
      {icon}
      <Text style={styles.emptyTitle}>{title}</Text>
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
      {action}
    </View>
  );
}

export function AppTabBar({ tabNavigation }: { tabNavigation?: BottomTabBarProps }) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const selectedRoute = tabNavigation?.state.routes[tabNavigation.state.index]?.name;
  const homeActive = tabNavigation ? selectedRoute === 'index' : pathname === '/' || pathname === '/home' || pathname === '/egg-results';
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
          {tab.name === 'home' ? <TabHomeIcon active={Boolean(tab.active)} /> : <TabMineIcon active={Boolean(tab.active)} />}
          <Text style={[styles.tabText, tab.active && styles.tabTextActive]}>{tab.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** 确定进度条：分页读取 0 → 1 的进度（不用于不可预估的请求）。 */
export function ProgressBar({ progress, style }: { progress: number; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(makeStyles);
  const value = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={[styles.progressTrack, style]}>
      <View style={[styles.progressFill, { width: `${value * 100}%` }]} />
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: t.colors.page },
  panel: { backgroundColor: t.colors.card, borderRadius: radius.md, padding: 12, borderWidth: 1, borderColor: t.colors.line },
  panelHero: { backgroundColor: t.colors.primaryPale, borderColor: t.colors.primaryBorder },
  panelSunken: { backgroundColor: t.colors.surface, borderColor: t.colors.line, shadowOpacity: 0, elevation: 0 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionLabel: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionMark: { width: 4, height: 15, borderRadius: 2, backgroundColor: t.colors.primary },
  sectionTitle: { flexShrink: 1, color: t.colors.ink, fontSize: 16, fontWeight: '900' },
  sectionTitleAction: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  sectionDetail: { color: t.colors.muted, fontSize: font.label, fontWeight: '600' },
  actionButton: { minHeight: 42, borderRadius: radius.sm, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  actionButtonCompact: { minHeight: 36, borderRadius: radius.sm, paddingHorizontal: 12 },
  actionPrimary: { backgroundColor: t.colors.primary },
  actionPrimaryPressed: { backgroundColor: t.colors.primaryPressed },
  actionSoft: { backgroundColor: t.colors.primarySoft },
  actionQuiet: { backgroundColor: t.colors.surfaceMuted },
  actionDisabled: { opacity: 0.48 },
  actionPressed: { opacity: 0.85 },
  actionText: { color: t.colors.primaryDark, fontSize: font.body, fontWeight: '800' },
  actionTextLight: { color: t.colors.onPrimary, fontSize: font.body + 1 },
  pageHeader: { minHeight: 50, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  brandTitle: { flex: 1, color: t.colors.ink, fontSize: font.display, fontWeight: '900' },
  headerActionSlot: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  backButton: { width: 36, height: 40, marginLeft: -9, alignItems: 'center', justifyContent: 'center' },
  settingsButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  settingsButtonCompact: { width: 28, height: 28, borderRadius: 14 },
  tabBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: t.colors.card, borderTopWidth: 1, borderColor: t.colors.line, paddingTop: 3, paddingBottom: 0, minHeight: 44 },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 41, marginHorizontal: 14, borderRadius: 12, overflow: 'hidden' },
  tabHighlight: { position: 'absolute', top: 0, width: 62, height: 25, borderRadius: 13, backgroundColor: t.colors.primarySoft },
  tabHighlightHidden: { opacity: 0 },
  tabText: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  tabTextActive: { color: t.colors.primaryDark, fontWeight: '900' },
  chip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: t.colors.surfaceMuted, borderWidth: 1, borderColor: 'transparent' },
  chipSelected: { backgroundColor: t.colors.primarySoft, borderColor: t.colors.primaryBorder },
  chipSelectedMint: { backgroundColor: t.colors.mint, borderColor: t.colors.mintBorder },
  chipSelectedRose: { backgroundColor: t.colors.roseSoft, borderColor: t.colors.roseBorder },
  chipDisabled: { opacity: 0.5 },
  chipText: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  chipTextSelected: { color: t.colors.primaryDark, fontWeight: '800' },
  chipTextMint: { color: t.colors.greenDark },
  chipTextRose: { color: t.colors.rose },
  empty: { alignItems: 'center', paddingVertical: 26, gap: 8 },
  emptyTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '800', textAlign: 'center' },
  emptyHint: { color: t.colors.muted, fontSize: font.label, lineHeight: 17, textAlign: 'center' },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: t.colors.line, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 2, backgroundColor: t.colors.primary },
});
