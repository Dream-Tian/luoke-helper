import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip, EmptyState, Page, PageHeader, Panel } from '../components/ui';
import { CachedImage } from '../components/CachedImage';
import { HistoryIcon } from '../components/icons';
import { loadMerchantHistory } from '../merchant-history-storage';
import { matchWatchedGoods } from '../merchant-alert';
import { MerchantRound, MerchantStatsRange, merchantStats } from '../merchant-history';
import { font, radius, Theme, useThemedStyles } from '../theme';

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
  const [rounds, setRounds] = useState<MerchantRound[] | null>(null);
  const [range, setRange] = useState<MerchantStatsRange>('week');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const saved = await loadMerchantHistory();
        if (alive) setRounds(saved);
      } catch {
        if (alive) setRounds([]);
      } finally {
        if (alive) setNow(Date.now());
      }
    })();
    return () => { alive = false; };
  }, []);

  const stats = useMemo(() => merchantStats(rounds ?? [], range, now), [range, rounds, now]);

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

  return (
    <Page>
      <PageHeader title="远行商人记录" back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Panel variant="hero" style={styles.statPanel}>
          <View style={styles.statHeading}>
            <Text style={styles.statTitle}>上架统计</Text>
            <View style={styles.rangeChips}>
              <Chip label="本周" selected={range === 'week'} onPress={() => setRange('week')} />
              <Chip label="本月" selected={range === 'month'} onPress={() => setRange('month')} />
            </View>
          </View>
          <View style={styles.statGrid}>
            {stats.items.map((item) => (
              <View key={item.keyword} style={styles.statCard}>
                <Text style={styles.statLabel}>{item.label}</Text>
                <Text style={styles.statValue}>{item.count}<Text style={styles.statUnit}> 次</Text></Text>
                <Text style={styles.statLast} numberOfLines={1}>
                  {item.lastAt === undefined ? '区间内未上架' : `最近 ${statMoment(item.lastAt, now)}`}
                </Text>
              </View>
            ))}
          </View>
          <Text style={styles.statFoot}>
            共记录 {rounds?.length ?? 0} 轮 · {range === 'week' ? '本周' : '本月'} {stats.rounds} 轮
          </Text>
        </Panel>

        {rounds === null ? null : groups.length ? groups.map((group) => (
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
              title="还没有商人记录"
              hint="打开首页、远行商人出摊后会自动记录每天四轮的商品。"
            />
          </Panel>
        )}
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 24, gap: 10 },
  statPanel: { padding: 13 },
  statHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  rangeChips: { flexDirection: 'row', gap: 6 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  statCard: { width: '48%', flexGrow: 1, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.cardGlassBorder, borderRadius: radius.md, paddingHorizontal: 11, paddingVertical: 9 },
  statLabel: { color: t.colors.ink, fontSize: font.label, fontWeight: '800' },
  statValue: { color: t.colors.ink, fontSize: 24, fontWeight: '900', marginTop: 2 },
  statUnit: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  statLast: { color: t.colors.muted, fontSize: font.caption, marginTop: 2 },
  statFoot: { color: t.colors.muted, fontSize: font.caption, marginTop: 11 },
  dayPanel: { padding: 12 },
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
});