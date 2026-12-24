import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton, EmptyState, Page, PageHeader, Panel, ProgressBar } from '../components/ui';
import { CachedImage } from '../components/CachedImage';
import { SizeIcon } from '../components/icons';
import { useDashboardData } from '../context/AppContext';
import type { EggSizeGuideEntry } from '../rocom';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

const hugeMedal = require('../../assets/medals/huge.png');
const miniMedal = require('../../assets/medals/mini.png');

type GuideMode = 'huge' | 'tiny';

const formatMeters = (value: number) => String(Number(value.toFixed(3)));
const formatKg = (value: number) => String(Number(value.toFixed(3)));

function PetIcon({ entry }: { entry: EggSizeGuideEntry }) {
  const styles = useThemedStyles(makeStyles);
  const [failed, setFailed] = useState<string>();
  return (
    <View style={styles.petIconBox}>
      {entry.image && failed !== entry.image
        ? <CachedImage source={{ uri: entry.image }} style={styles.petIcon} onError={() => setFailed(entry.image)} accessibilityLabel={entry.name} />
        : <Text style={styles.petFallback}>✦</Text>}
    </View>
  );
}

function GuideRow({ entry, mode }: { entry: EggSizeGuideEntry; mode: GuideMode }) {
  const styles = useThemedStyles(makeStyles);
  const huge = mode === 'huge';
  const heightMin = huge ? entry.hugeHeightMin : entry.tinyHeightMin;
  const heightMax = huge ? entry.hugeHeightMax : entry.tinyHeightMax;
  const weightMin = huge ? entry.hugeWeightMin : entry.tinyWeightMin;
  const weightMax = huge ? entry.hugeWeightMax : entry.tinyWeightMax;
  return (
    <View style={styles.row}>
      <PetIcon entry={entry} />
      <View style={styles.rowBody}>
        <View style={styles.nameLine}>
          <Text style={styles.name} numberOfLines={1}>{entry.name}{entry.formLabel ? ` · ${entry.formLabel}` : ''}</Text>
          <View style={styles.poolBadge}><Text style={styles.poolText}>{entry.poolLabel}</Text></View>
          {entry.handbookNo ? <View style={styles.noBadge}><Text style={styles.noText}>#{entry.handbookNo}</Text></View> : null}
        </View>
        <Text style={styles.bodyRange}>蛋范围 {entry.eggHeightLabel ?? '—'} · {entry.eggWeightLabel ?? '—'}</Text>
        <View style={[styles.thresholdLine, huge ? styles.thresholdHuge : styles.thresholdTiny]}>
          <Image source={huge ? hugeMedal : miniMedal} style={styles.thresholdMedal} />
          <Text
            style={[styles.thresholdText, huge ? styles.thresholdTextHuge : styles.thresholdTextTiny]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}>
            {huge ? '大块头' : '小不点'}：身高 {formatMeters(heightMin)} - {formatMeters(heightMax)} m · 体重 {formatKg(weightMin)} - {formatKg(weightMax)} kg
          </Text>
        </View>
      </View>
    </View>
  );
}

export default function SizeGuideScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { queryEggSizeGuide } = useDashboardData();
  const [entries, setEntries] = useState<EggSizeGuideEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const [ratio, setRatio] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<GuideMode>('huge');
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    setBusy(true);
    setError('');
    setProgress('正在读取蛋图鉴…');
    setRatio(null);
    try {
      const result = await queryEggSizeGuide((completed, total) => {
        if (request.current === id) {
          setProgress(`正在读取图鉴 ${completed}/${total} 页`);
          setRatio(total > 0 ? completed / total : null);
        }
      });
      if (request.current === id) {
        setEntries(result);
        setReady(true);
      }
    } catch (caught) {
      if (request.current === id) setError(caught instanceof Error ? caught.message : '体型数据暂时不可用。');
    } finally {
      if (request.current === id) {
        setBusy(false);
        setProgress('');
        setRatio(null);
      }
    }
  }, [queryEggSizeGuide]);

  useEffect(() => {
    // 延后到本轮渲染之后，避免在 effect 内同步 setState。
    const timer = setTimeout(() => { void load(); }, 0);
    return () => {
      clearTimeout(timer);
      request.current += 1;
    };
  }, [load]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return entries;
    return entries.filter((entry) => `${entry.name} ${entry.formLabel ?? ''} ${entry.handbookNo ?? ''} ${entry.poolLabel}`.toLowerCase().includes(keyword));
  }, [entries, query]);

  return (
    <Page>
      <PageHeader title="蛋体型参考" back />
      {!ready ? (
        <View style={styles.stateWrap}>
          <Panel style={styles.state}>
            {busy ? (
              <><ActivityIndicator size="small" color={colors.primary} /><Text style={styles.stateText}>{progress || '正在读取体型数据…'}</Text>
                {ratio !== null ? <ProgressBar progress={ratio} style={styles.progressBar} /> : null}</>
            ) : (
              <><Text accessibilityRole="alert" style={styles.error}>{error || '暂时无法读取体型数据。'}</Text><ActionButton title="重新读取" tone="soft" compact onPress={() => void load()} /></>
            )}
          </Panel>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(entry) => `${entry.id}:${entry.formLabel ?? ''}`}
          renderItem={({ item }) => <GuideRow entry={item} mode={mode} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <Panel variant="hero" style={styles.hero}>
                <View style={styles.heroHeading}>
                  <View style={styles.heroIcon}><SizeIcon size={30} /></View>
                  <View style={styles.heroText}>
                    <Text style={styles.heroTitle}>大块头 / 小不点蛋范围</Text>
                    <Text style={styles.heroHint}>身高和体重需同时达标。最高 2% 为大块头，最低 2% 为小不点。</Text>
                  </View>
                </View>
                <Text style={styles.count}>{filtered.length === entries.length ? `共 ${entries.length} 个蛋配置` : `匹配 ${filtered.length} / ${entries.length} 个蛋配置`}</Text>
              </Panel>
              <TextInput
                accessibilityLabel="搜索精灵名称、形态或图鉴编号"
                value={query}
                onChangeText={setQuery}
                placeholder="搜索精灵名称、形态或图鉴编号"
                placeholderTextColor={colors.subtle}
                style={styles.search}
                clearButtonMode="while-editing"
              />
              <View style={styles.toggleRow}>
                {(['huge', 'tiny'] as const).map((key) => (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: mode === key }}
                    onPress={() => setMode(key)}
                    style={[styles.toggle, mode === key && styles.toggleActive]}>
                    <Image source={key === 'huge' ? hugeMedal : miniMedal} style={styles.toggleMedal} />
                    <Text style={[styles.toggleText, mode === key && styles.toggleTextActive]}>{key === 'huge' ? '大块头' : '小不点'}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          }
          ListEmptyComponent={
            <Panel style={styles.emptyPanel}>
              <EmptyState icon={<SizeIcon size={40} />} title="没有找到匹配的蛋配置" hint="试试精灵名称、形态或图鉴编号。" />
            </Panel>
          }
          ListFooterComponent={<Text style={styles.note}>区间按蛋的身高、体重范围计算，身高和体重需同时落入；界面最多显示 3 位小数，仅作奖牌判断参考。数据来自精灵蛋图鉴，同一形态有多个蛋配置时会分别列出。</Text>}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        />
      )}
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 24 },
  header: { gap: 7, marginBottom: 7 },
  hero: { padding: 12 },
  heroHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  heroIcon: { width: 42, height: 42, borderRadius: radius.xs, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  heroText: { flex: 1 },
  heroTitle: { color: t.colors.primaryDark, fontSize: font.subtitle, fontWeight: '900' },
  heroHint: { color: t.colors.muted, fontSize: font.label, lineHeight: 16, marginTop: 3 },
  toggleRow: { flexDirection: 'row', alignSelf: 'flex-end', gap: 8, marginTop: -2 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: t.colors.surfaceMuted, borderWidth: 1, borderColor: t.colors.line },
  toggleActive: { backgroundColor: t.colors.card, borderColor: t.colors.primary },
  toggleMedal: { width: 16, height: 16 },
  toggleText: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  toggleTextActive: { color: t.colors.primaryDark, fontWeight: '900' },
  count: { color: t.colors.muted, fontSize: font.caption, marginTop: 8 },
  search: { backgroundColor: t.colors.card, color: t.colors.ink, borderRadius: radius.sm, borderWidth: 1, borderColor: t.colors.line, paddingHorizontal: 13, paddingVertical: 8, fontSize: font.body, minHeight: 40 },
  row: { flexDirection: 'row', gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.line, marginBottom: 8 },
  petIconBox: { width: 46, height: 46, borderRadius: 13, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  petIcon: { width: 42, height: 42 },
  petFallback: { color: t.colors.primary, fontSize: 24 },
  rowBody: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flex: 1, color: t.colors.ink, fontSize: font.body, fontWeight: '900' },
  poolBadge: { backgroundColor: t.colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 },
  poolText: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '800' },
  noBadge: { backgroundColor: t.colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 },
  noText: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '800' },
  bodyRange: { color: t.colors.muted, fontSize: font.caption, marginTop: 3 },
  thresholdLine: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', maxWidth: '100%', marginTop: 5, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6 },
  thresholdHuge: { backgroundColor: t.colors.mint },
  thresholdTiny: { backgroundColor: t.colors.roseSoft },
  thresholdMedal: { width: 15, height: 15 },
  thresholdText: { flexShrink: 1, fontSize: font.caption, lineHeight: 15, fontWeight: '800' },
  thresholdTextHuge: { color: t.colors.greenDark },
  thresholdTextTiny: { color: t.colors.rose },
  stateWrap: { padding: 12 },
  state: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  stateText: { color: t.colors.muted, fontSize: font.label },
  progressBar: { width: '70%', marginTop: 8 },
  error: { color: t.colors.red, fontSize: font.meta, lineHeight: 18, textAlign: 'center' },
  emptyPanel: { marginTop: 2 },
  note: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 15, textAlign: 'center', paddingHorizontal: 6, marginTop: 10 },
});
