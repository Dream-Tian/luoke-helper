import { accountScreen, type AccountProps } from '../components/AccountScreen';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ActionButton, EggGlyph, EmptyState, Page, PageHeader, Panel } from '../components/ui';
import { HistoryIcon } from '../components/icons';
import { shinyEggImages } from '../data/shiny-egg-images';
import {
  formatShinyEggTimelineDay,
  groupShinyEggTimelineByDay,
  SHINY_EGG_TIMELINE_LIMIT,
  ShinyEggTimelineDay,
  ShinyEggTimelineEntry,
  shinyEggTimelineSide,
} from '../shiny-egg-timeline';
import { clearShinyEggTimeline, loadShinyEggTimeline } from '../shiny-egg-timeline-storage';
import { isSpecialEgg } from '../shiny-eggs';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

type TimelineRow =
  | { kind: 'day'; key: string; day: ShinyEggTimelineDay }
  | { kind: 'event'; key: string; entry: ShinyEggTimelineEntry; last: boolean; side: 'left' | 'right' };

function DayHeader({ day }: { day: ShinyEggTimelineDay }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.dayHeader}>
      <View style={styles.dayHeaderLine} />
      <View style={styles.dayPill}>
        <Text style={styles.dayLabel} numberOfLines={1}>{day.label}</Text>
        <Text style={styles.dayCount}>{day.entries.length} 条</Text>
      </View>
      <View style={styles.dayHeaderLine} />
    </View>
  );
}

function TimelineEvent({ entry, last, side }: { entry: ShinyEggTimelineEntry; last: boolean; side: 'left' | 'right' }) {
  const styles = useThemedStyles(makeStyles);
  const image = shinyEggImages[entry.eggId]?.color;
  const minus = entry.delta < 0;
  const card = (
    <View style={styles.eventCard}>
      <View style={styles.eggBox}>
        {image ? <Image source={image} style={styles.eggImage} resizeMode="contain" /> : <EggGlyph size={26} />}
      </View>
      <View style={styles.eventBody}>
        <View style={styles.eventTop}>
          <Text style={styles.eggName} numberOfLines={1}>
            {entry.eggName}
            {entry.form ? <Text style={styles.formInline}> · {entry.form}</Text> : null}
          </Text>
          <View style={[styles.deltaBadge, minus && styles.deltaBadgeMinus]}>
            <Text style={[styles.deltaText, minus && styles.deltaTextMinus]}>{minus ? '-1' : '+1'}</Text>
          </View>
        </View>
        <View style={styles.metaRow}>
          <View style={styles.seasonChip}><Text style={styles.seasonText}>{isSpecialEgg(entry.eggId) ? '特殊' : `S${entry.season}`}</Text></View>
          <Text style={styles.metaText} numberOfLines={1}>
            {minus ? '更正后' : '收集后'} x{entry.countAfter}
          </Text>
        </View>
      </View>
    </View>
  );
  return (
    <View style={styles.timelineRow}>
      <View style={[styles.side, styles.sideGap]}>{side === 'left' ? card : null}</View>
      <View style={styles.rail}>
        <View style={[styles.railLine, last ? styles.railLineLast : styles.railLineFull]} />
        <View style={[styles.railDot, minus && styles.railDotMinus]} />
      </View>
      <View style={[styles.side, styles.sideGap]}>{side === 'right' ? card : null}</View>
    </View>
  );
}

export default accountScreen(ShinyEggTimelineScreen);

function ShinyEggTimelineScreen({ scope }: AccountProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [entries, setEntries] = useState<ShinyEggTimelineEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');
  const [now] = useState(() => Date.now());
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    setBusy(true);
    setError('');
    try {
      const saved = await loadShinyEggTimeline(scope);
      if (request.current === id) {
        setEntries(saved);
        setReady(true);
      }
    } catch {
      if (request.current === id) setError('无法读取收集时间线，请重试。');
    } finally {
      if (request.current === id) setBusy(false);
    }
  }, [scope]);

  useFocusEffect(useCallback(() => {
    // 延迟到本轮渲染之后再读取，避免在 effect 内同步 setState。
    const timer = setTimeout(() => { void load(); }, 0);
    return () => {
      clearTimeout(timer);
      request.current += 1;
    };
  }, [load]));

  const groups = useMemo(() => groupShinyEggTimelineByDay(entries, now), [entries, now]);
  const rows = useMemo<TimelineRow[]>(() => groups.flatMap((day): TimelineRow[] => [
    { kind: 'day', key: `day-${day.key}`, day },
    ...day.entries.map((entry, index): TimelineRow => ({
      kind: 'event',
      key: entry.id,
      entry,
      last: index === day.entries.length - 1,
      side: shinyEggTimelineSide(entry),
    })),
  ]), [groups]);

  const clearAll = async () => {
    setClearing(true);
    try {
      await clearShinyEggTimeline(scope);
      setEntries([]);
      setError('');
    } catch {
      Alert.alert('清空失败', '无法写入本机记录，请稍后重试。');
    } finally {
      setClearing(false);
    }
  };

  const confirmClear = () => {
    if (!entries.length || clearing) return;
    Alert.alert('清空收集时间线？', `将删除本机保存的 ${entries.length} 条记录，且无法恢复。异色蛋数量不会被修改。`, [
      { text: '取消', style: 'cancel' },
      { text: '清空', style: 'destructive', onPress: () => void clearAll() },
    ]);
  };

  const goCollect = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/shiny-eggs');
  };

  return (
    <Page>
      <PageHeader title="收集时间线" back />
      {!ready ? (
        <View style={styles.stateWrap}>
          <Panel style={styles.state}>
            {busy ? (
              <><ActivityIndicator size="small" color={colors.primary} /><Text style={styles.stateText}>正在读取收集时间线…</Text></>
            ) : (
              <><Text accessibilityRole="alert" style={styles.error}>{error || '暂时无法读取收集时间线。'}</Text><ActionButton title="重新读取" tone="soft" compact onPress={() => void load()} /></>
            )}
          </Panel>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.key}
          renderItem={({ item }) => item.kind === 'day' ? <DayHeader day={item.day} /> : <TimelineEvent entry={item.entry} last={item.last} side={item.side} />}
          ListHeaderComponent={
            error || entries.length ? (
              <>
                {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
                {entries.length ? (
                  <Panel variant="hero" style={styles.summary}>
                    <View style={styles.summaryText}>
                      <Text style={styles.summaryTitle}>共 {entries.length} 条记录</Text>
                      <Text style={styles.summaryHint}>最近一次 {formatShinyEggTimelineDay(entries[0].at, now)} · 只保存在本机</Text>
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel="清空收集时间线" disabled={clearing} hitSlop={6} onPress={confirmClear} style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}>
                      <Text style={styles.clearText}>{clearing ? '清空中…' : '清空'}</Text>
                    </Pressable>
                  </Panel>
                ) : null}
              </>
            ) : null
          }
          ListEmptyComponent={
            <Panel style={styles.emptyPanel}>
              <EmptyState
                icon={<HistoryIcon size={40} />}
                title="还没有收集记录"
                hint="在异色蛋图鉴中确认收集后，这里会按时间记录每一次变化。"
                action={<ActionButton title="去收集" tone="soft" compact onPress={goCollect} />}
              />
            </Panel>
          }
          ListFooterComponent={<Text style={styles.note}>每次手动收集 +1 或更正 -1 都会记录在这里；从快照更新的记录也会按日期写入。最多保留 {SHINY_EGG_TIMELINE_LIMIT} 条。清空时间线不会修改异色蛋数量。</Text>}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        />
      )}
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 20 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, marginBottom: 0 },
  summaryText: { flex: 1 },
  summaryTitle: { color: t.colors.primaryDark, fontSize: font.subtitle, fontWeight: '900' },
  summaryHint: { color: t.colors.muted, fontSize: font.label, marginTop: 3 },
  clearButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line },
  clearText: { color: t.colors.red, fontSize: font.label, fontWeight: '800' },
  pressed: { opacity: 0.7 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, paddingBottom: 8 },
  dayHeaderLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: t.colors.line },
  dayPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: t.colors.surfaceMuted, flexShrink: 1 },
  dayLabel: { flexShrink: 1, color: t.colors.inkSoft, fontSize: font.meta, fontWeight: '900' },
  dayCount: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  timelineRow: { flexDirection: 'row' },
  side: { flex: 1, minWidth: 0 },
  sideGap: { paddingHorizontal: 6 },
  rail: { width: 20, alignItems: 'center' },
  railLine: { position: 'absolute', left: 9.25, top: 0, width: 1.5, backgroundColor: t.colors.primaryBorder },
  railLineFull: { bottom: 0 },
  railLineLast: { height: 13 },
  railDot: { position: 'absolute', left: 5.5, top: 13, width: 9, height: 9, borderRadius: 5, backgroundColor: t.colors.green },
  railDotMinus: { backgroundColor: t.colors.rose },
  eventCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, marginBottom: 6, borderRadius: radius.sm, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.line },
  eggBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.primaryPale },
  eggImage: { width: 34, height: 34 },
  eventBody: { flex: 1, minWidth: 0 },
  eventTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  eggName: { flex: 1, color: t.colors.ink, fontSize: font.meta, fontWeight: '900' },
  formInline: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  deltaBadge: { minWidth: 26, alignItems: 'center', paddingHorizontal: 5, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: t.colors.mint },
  deltaBadgeMinus: { backgroundColor: t.colors.roseSoft },
  deltaText: { color: t.colors.greenDark, fontSize: font.caption, fontWeight: '900' },
  deltaTextMinus: { color: t.colors.rose },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  seasonChip: { paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, backgroundColor: t.colors.primarySoft },
  seasonText: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '800' },
  metaText: { flex: 1, color: t.colors.muted, fontSize: font.caption },
  stateWrap: { padding: 12 },
  state: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  stateText: { color: t.colors.muted, fontSize: font.label },
  error: { color: t.colors.red, fontSize: font.meta, lineHeight: 18, textAlign: 'center' },
  errorText: { color: t.colors.red, fontSize: font.label, lineHeight: 16, textAlign: 'center', marginBottom: 8 },
  emptyPanel: { marginTop: 6 },
  note: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 14, textAlign: 'center', paddingHorizontal: 6, marginTop: 8 },
});
