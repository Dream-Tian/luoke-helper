import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip, EmptyState, Page, PageHeader, Panel } from '../components/ui';
import { CachedImage } from '../components/CachedImage';
import { ArrowUpIcon, CalendarIcon, ChevronRight, HistoryIcon } from '../components/icons';
import { MerchantCalendar } from '../components/MerchantCalendar';
import { MerchantStatDetailModal } from '../components/MerchantStatDetailModal';
import { beijingDayKey } from '../merchant-calendar';

import { loadMerchantHistory, syncMerchantHistory } from '../merchant-history-storage';
import { matchWatchedGoods } from '../merchant-alert';
import { MerchantGoodStat, MerchantRound, MerchantStatsRange, merchantSalePeriods, merchantStats } from '../merchant-history';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

const HOUR = 60 * 60 * 1000;
const SHANGHAI_OFFSET = 8 * HOUR;
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function beijing(ms: number): Date {
  return new Date(ms + SHANGHAI_OFFSET);
}

function dayKey(ms: number): string {
  const date = beijing(ms);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function dayLabel(ms: number, now: number): string {
  const date = beijing(ms);
  const current = beijing(now);
  const startOf = (value: Date) => Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  const days = Math.round((startOf(current) - startOf(date)) / (24 * HOUR));
  const label = `${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
  if (days <= 0) return `今天 · ${label}`;
  if (days === 1) return `昨天 · ${label}`;
  return `${label} · ${WEEKDAYS[date.getUTCDay()]}`;
}

function clock(ms: number): string {
  const date = beijing(ms);
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

function roundRange(start: number): string {
  return `${clock(start)} – ${clock(start + 4 * HOUR)}`;
}

function statMoment(ms: number, now: number): string {
  if (dayKey(ms) === dayKey(now)) return `今天 ${clock(ms)}`;
  const date = beijing(ms);
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日 ${clock(ms)}`;
}

type DayGroup = { key: string; label: string; rounds: MerchantRound[] };

export default function MerchantHistoryScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [rounds, setRounds] = useState<MerchantRound[] | null>(null);
  const [range, setRange] = useState<MerchantStatsRange>('week');
  const [selectedStat, setSelectedStat] = useState<MerchantGoodStat | null>(null);
  const [statsOpen, setStatsOpen] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [syncing, setSyncing] = useState(false);
  const [visibleDays, setVisibleDays] = useState(7);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState('');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showTop, setShowTop] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();
  const alive = useRef(true);

  const sync = useCallback(async (force: boolean) => {
    if (force) setSyncing(true);
    try {
      const result = await syncMerchantHistory(force);
      if (!alive.current) return;
      if (result.rounds) setRounds(result.rounds);
      setNow(Date.now());
    } finally {
      if (alive.current && force) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    const reload = async () => {
      try {
        const saved = await loadMerchantHistory();
        if (!cancelled) setRounds(saved);
      } catch {
        if (!cancelled) setRounds((current) => current ?? []);
      }
      if (cancelled) return;
      setNow(Date.now());
      // 先显示本机记录，再补录远行日历已发布的轮次。
      void sync(false);
    };
    const timer = setTimeout(() => { void reload(); }, 0);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void reload();
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [sync]));

  const stats = useMemo(() => merchantStats(rounds ?? [], range, now), [range, rounds, now]);
  const selectedPeriods = useMemo(
    () => selectedStat ? merchantSalePeriods(rounds ?? [], selectedStat.keyword, range, now) : [],
    [now, range, rounds, selectedStat],
  );

  const groups = useMemo<DayGroup[]>(() => {
    const result: DayGroup[] = [];
    for (const round of rounds ?? []) {
      const key = dayKey(round.start);
      const last = result[result.length - 1];
      if (!last || last.key !== key) {
        result.push({ key, label: dayLabel(round.start, now), rounds: [] });
      }
      result[result.length - 1].rounds.push(round);
    }
    return result;
  }, [now, rounds]);

  const markedDays = useMemo(() => new Set(groups.map((group) => group.key)), [groups]);
  const filteredGroups = useMemo(() => (selectedDay ? groups.filter((group) => group.key === selectedDay) : groups), [groups, selectedDay]);
  const visibleGroups = useMemo(() => filteredGroups.slice(0, visibleDays), [filteredGroups, visibleDays]);
  const loadMore = () => setVisibleDays((count) => Math.min(count + 7, filteredGroups.length));
  const backToTop = () => scrollRef.current?.scrollTo({ y: 0, animated: true });
  const selectDay = (day: string) => {
    setSelectedDay(day);
    setVisibleDays(7);
    setCalendarOpen(false);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
  };
  const clearDay = () => {
    setSelectedDay(null);
    setVisibleDays(7);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
  };
  const selectedLabel = selectedDay ? groups.find((group) => group.key === selectedDay)?.label ?? selectedDay : '';
  const todayKey = beijingDayKey(now);
  const openCalendar = () => {
    setCalendarMonth((selectedDay ?? groups[0]?.key ?? todayKey).slice(0, 7));
    setCalendarOpen(true);
  };

  return (
    <Page>
      <PageHeader title="远行商人记录" back action={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="按日期筛选"
          accessibilityState={{ expanded: calendarOpen }}
          hitSlop={8}
          onPress={openCalendar}
          style={({ pressed }) => [styles.headerButton, selectedDay && styles.headerButtonActive, pressed && styles.headerButtonPressed]}>
          <CalendarIcon size={18} color={selectedDay ? colors.onPrimary : undefined} />
        </Pressable>
      } />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={syncing} onRefresh={() => void sync(true)} tintColor={colors.primary} colors={[colors.primary]} />}
        onScroll={({ nativeEvent }) => {
          const { contentOffset, layoutMeasurement, contentSize } = nativeEvent;
          setShowTop(contentOffset.y > 520);
          if (visibleDays < filteredGroups.length && contentOffset.y + layoutMeasurement.height >= contentSize.height - 360) loadMore();
        }}
        scrollEventThrottle={120}>
        <Panel variant="hero" style={styles.statPanel}>
          <View style={styles.statHeading}>
            <Text style={styles.statTitle}>上架统计</Text>
            <View style={styles.rangeChips}>
              <Chip label="本周" selected={range === 'week'} onPress={() => setRange('week')} />
              <Chip label="本月" selected={range === 'month'} onPress={() => setRange('month')} />
              <Chip label="总共" selected={range === 'all'} onPress={() => setRange('all')} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={statsOpen ? '收起上架统计' : '展开上架统计'}
                accessibilityState={{ expanded: statsOpen }}
                onPress={() => setStatsOpen((open) => !open)}
                style={styles.foldButton}>
                <View style={{ transform: [{ rotate: statsOpen ? '-90deg' : '90deg' }] }}>
                  <ChevronRight size={14} />
                </View>
              </Pressable>
            </View>
          </View>
          {statsOpen ? <View style={styles.statGrid}>
            {stats.items.map((item) => (
              <Pressable
                key={item.keyword}
                accessibilityRole="button"
                accessibilityLabel={rounds === null ? `${item.label}，正在读取` : `${item.label}，${item.count}次，查看出现日期和时间段`}
                accessibilityHint="显示当前统计范围内该商品的上架日期和时间段"
                onPress={() => setSelectedStat(item)}
                disabled={rounds === null}
                style={({ pressed }) => [styles.statCard, pressed && styles.statCardPressed, rounds === null && styles.statCardLoading]}>
                <View style={styles.statTop}>
                  <Text style={styles.statLabel}>{item.label}</Text>
                  <Text style={styles.statValue}>{rounds === null ? '—' : item.count}<Text style={styles.statUnit}>{rounds === null ? '' : ' 次'}</Text></Text>
                </View>
                <Text style={styles.statLast} numberOfLines={1}>
                  {rounds === null ? '正在读取记录…' : item.lastAt === undefined ? '未上架' : `最近 ${statMoment(item.lastAt, now)}`}
                </Text>
              </Pressable>
            ))}
          </View> : null}
        </Panel>

        {selectedDay ? (
          <View style={styles.filterBar}>
            <Text style={styles.filterText}>筛选：{selectedLabel}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="清除日期筛选" onPress={clearDay} hitSlop={8}>
              <Text style={styles.filterClear}>清除</Text>
            </Pressable>
          </View>
        ) : null}

        {rounds === null ? (
          <Panel style={styles.loadingPanel}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingText}>正在读取商人记录…</Text>
          </Panel>
        ) : groups.length ? visibleGroups.map((group) => (
          <Panel key={group.key} style={styles.dayPanel}>
            <Text style={styles.dayLabel}>{group.label}</Text>
            {group.rounds.map((round, index) => (
              <View key={round.start} style={[styles.roundRow, index > 0 && styles.roundDivider]}>
                <View style={styles.roundHeading}>
                  <Text style={styles.roundTitle}>第 {round.round} 轮</Text>
                  <Text style={styles.roundTime}>{roundRange(round.start)}</Text>
                </View>
                <View style={styles.goodList}>
                  {round.goods.map((good, goodIndex) => {
                    const watched = matchWatchedGoods([good]).keywords.length > 0;
                    return (
                      <View key={`${good.name}-${goodIndex}`} style={[styles.goodChip, watched && styles.goodChipWatched]}>
                        {good.image ? <CachedImage source={{ uri: good.image }} style={styles.goodImage} /> : null}
                        <Text style={[styles.goodName, watched && styles.goodNameWatched]} numberOfLines={1}>{good.name}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </Panel>
        )) : (
          <Panel style={styles.emptyPanel}>
            <EmptyState
              icon={<HistoryIcon size={38} />}
              title={selectedDay ? "这一天没有记录" : "还没有商人记录"}
              hint={selectedDay ? "换一天看看，或清除日期筛选。" : "读取本轮商品时会自动保存，打开记录页也会补录往期轮次。"}
            />
          </Panel>
        )}
        {rounds !== null && visibleDays < filteredGroups.length ? (
          <Pressable accessibilityRole="button" accessibilityLabel="显示更多" onPress={loadMore} style={({ pressed }) => [styles.loadMore, pressed && styles.loadMorePressed]}>
            <Text style={styles.loadMoreText}>显示更多</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {showTop ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="回到顶部"
          onPress={backToTop}
          style={({ pressed }) => [styles.fab, { bottom: Math.max(insets.bottom, 12) + 12 }, pressed && styles.fabPressed]}>
          <ArrowUpIcon size={19} />
        </Pressable>
      ) : null}

      <MerchantStatDetailModal
        visible={selectedStat !== null}
        item={selectedStat}
        range={range}
        periods={selectedPeriods}
        onClose={() => setSelectedStat(null)}
      />

      <MerchantCalendar
        visible={calendarOpen}
        selected={selectedDay}
        month={calendarMonth || todayKey.slice(0, 7)}
        onMonthChange={setCalendarMonth}
        today={todayKey}
        marked={markedDays}
        earliest={groups[groups.length - 1]?.key ?? null}
        latest={groups[0]?.key ?? null}
        onSelect={selectDay}
        onClear={clearDay}
        onClose={() => setCalendarOpen(false)}
      />
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 24, gap: 10 },
  headerButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line },
  headerButtonActive: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  headerButtonPressed: { opacity: 0.7 },
  filterBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  filterText: { color: t.colors.ink, fontSize: font.label, fontWeight: '800' },
  filterClear: { color: t.colors.primary, fontSize: font.label, fontWeight: '800' },
  fab: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line, ...t.shadows.overlay },
  fabPressed: { opacity: 0.7 },
  statPanel: { padding: 12 },
  statHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  rangeChips: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  foldButton: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.cardGlassBorder, alignItems: 'center', justifyContent: 'center' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  statCard: { width: '48%', flexGrow: 1, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.cardGlassBorder, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 6 },
  statCardPressed: { opacity: 0.72 },
  statCardLoading: { opacity: 0.7 },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  statLabel: { color: t.colors.ink, fontSize: font.caption, fontWeight: '800' },
  statValue: { color: t.colors.ink, fontSize: 16, fontWeight: '900' },
  statUnit: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  statLast: { color: t.colors.muted, fontSize: font.caption, marginTop: 2 },
  dayPanel: { padding: 12 },
  loadMore: { alignItems: 'center', paddingVertical: 14 },
  loadMorePressed: { opacity: 0.6 },
  loadMoreText: { color: t.colors.primary, fontSize: font.label, fontWeight: '800' },
  dayLabel: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  roundRow: { marginTop: 10 },
  roundDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.line, paddingTop: 10 },
  roundHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  roundTitle: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '900' },
  roundTime: { color: t.colors.muted, fontSize: font.caption, fontVariant: ['tabular-nums'] },
  goodList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  goodChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: t.colors.surfaceMuted, borderRadius: radius.sm, paddingHorizontal: 7, paddingVertical: 4, maxWidth: '100%' },
  goodChipWatched: { backgroundColor: t.colors.cream, borderWidth: 1, borderColor: t.colors.goldBorder },
  goodImage: { width: 18, height: 18 },
  goodName: { color: t.colors.inkSoft, fontSize: font.caption, fontWeight: '700', flexShrink: 1 },
  goodNameWatched: { color: t.colors.goldDark, fontWeight: '900' },
  emptyPanel: { alignItems: 'center', paddingVertical: 26 },
  loadingPanel: { minHeight: 88, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
});
