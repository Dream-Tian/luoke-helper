import React, { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, type ScrollViewProps, useWindowDimensions, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUpIcon, BackChevron, SearchIcon } from './icons';
import { collectionColors as palette, useTheme } from '../theme';

export function CollectionScroll({ children, contentContainerStyle, accent }: React.PropsWithChildren<{
  contentContainerStyle: ScrollViewProps['contentContainerStyle'];
  accent: string;
}>) {
  const scroll = useRef<ScrollView>(null);
  const [showTop, setShowTop] = useState(false);
  const { shadows } = useTheme();
  const bottom = Math.max(useSafeAreaInsets().bottom, 12) + 12;

  return <>
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[contentContainerStyle, { paddingBottom: bottom + 56 }]}
      scrollEventThrottle={80}
      onScroll={({ nativeEvent: { contentOffset, layoutMeasurement } }) => {
        setShowTop(contentOffset.y > Math.min(520, layoutMeasurement.height * 0.8));
      }}>
      {children}
    </ScrollView>
    {showTop && <Pressable
      accessibilityRole="button"
      accessibilityLabel="回到顶部"
      onPress={() => scroll.current?.scrollTo({ y: 0, animated: true })}
      style={({ pressed }) => [styles.toTop, shadows.raised, { bottom, backgroundColor: accent, opacity: pressed ? 0.75 : 1 }]}>
      <ArrowUpIcon size={21} color={palette.white} />
    </Pressable>}
  </>;
}

export function CollectionHeader({ eggs, uid, actions, children }: React.PropsWithChildren<{
  eggs?: boolean; uid: string; actions: React.ReactNode;
}>) {
  const { dark } = useTheme();
  const { width } = useWindowDimensions();
  const ink = dark ? palette.white : eggs ? palette.eggInk : palette.glassInk;
  return <View style={[styles.hero, { minHeight: Math.min(184, Math.max(124, width * 0.38)) }]}>
    <View pointerEvents="none" style={styles.crop}>
      {/* Each half of the atlas is a 2:1 banner. */}
      <View style={styles.banner}>
        <Image accessible={false} source={require('../../assets/collection/banners.png')} resizeMode="stretch"
          style={[styles.art, !eggs && { top: '-100%' }, dark && { opacity: 0.34 }]} />
      </View>
    </View>
    <View style={styles.nav}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回" style={styles.back}
        onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
        <BackChevron color={ink} />
      </Pressable>
      <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={[styles.title, { color: ink }]}>{eggs ? '异色蛋收集' : '炫彩统计'}</Text>
      {uid ? <Text style={[styles.uid, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit>UID {uid}</Text> : null}
      {actions}
    </View>
    <View style={[styles.copy, !eggs && { width: '38%' }]}>
      {children}
    </View>
  </View>;
}

export function CollectionSearch({ value, onChange, placeholder, children }: React.PropsWithChildren<{
  value: string; onChange: (value: string) => void; placeholder: string;
}>) {
  const { colors } = useTheme();
  return <View style={styles.row}>
    <View style={[styles.field, { backgroundColor: colors.card, borderColor: colors.line }]}>
      <SearchIcon size={17} color={colors.muted} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={placeholder}
        placeholderTextColor={colors.muted} style={[styles.input, { color: colors.ink }]} returnKeyType="search" />
      {value.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="清空搜索" hitSlop={6} onPress={() => onChange('')}>
        <Text style={[styles.clear, { color: colors.muted }]}>×</Text>
      </Pressable>}
    </View>
    {children}
  </View>;
}

export function CollectionTabs<T extends string>({ options, value, onChange, accent }: {
  options: readonly {key: T; label: string}[]; value: T; onChange: (key: T) => void; accent: string;
}) {
  const { colors } = useTheme();
  return <View style={[styles.row, { borderBottomWidth: 1, borderColor: colors.line }]}>
    {options.map(({ key, label }) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: value === key }}
      onPress={() => onChange(key)} style={styles.tab}>
      <Text style={{ fontWeight: '800', fontSize: 14, color: key === value ? accent : colors.muted }}>{label}</Text>
      {key === value && <View style={[styles.line, { backgroundColor: accent }]} />}
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  toTop: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  hero: { marginHorizontal: -12, paddingBottom: 6 },
  crop: { ...StyleSheet.absoluteFill, overflow: 'hidden', justifyContent: 'center', backgroundColor: palette.night },
  banner: { width: '100%', aspectRatio: 2, minHeight: '100%', overflow: 'hidden' },
  art: { position: 'absolute', width: '100%', height: '200%', top: 0 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 10, paddingTop: 2 },
  back: { marginRight: -10, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  copy: { flexGrow: 1, justifyContent: 'center', marginLeft: 14, width: '46%', gap: 3 },
  uid: { maxWidth: '32%', fontSize: 12, fontWeight: '700' },
  title: { flexShrink: 1, marginRight: 'auto', fontSize: 21, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14 },
  clear: { width: 26, textAlign: 'center', fontSize: 22 },
  input: { flex: 1, minHeight: 36, paddingVertical: 3, fontSize: 14 },
  tab: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', bottom: -1, width: 38, height: 3, borderRadius: 2 },
});
