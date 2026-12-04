import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { font, radius, Theme, useThemedStyles } from '../theme';
import { MerchantGoodStat, MerchantSalePeriod, MerchantStatsRange } from '../merchant-history';

const SHANGHAI_OFFSET = 8 * 60 * 60 * 1000;
const RANGE_LABELS: Record<MerchantStatsRange, string> = {
  week: '本周',
  month: '本月',
  all: '总共',
};

function beijing(ms: number): Date {
  return new Date(ms + SHANGHAI_OFFSET);
}

function dayKey(ms: number): string {
  const date = beijing(ms);
  return `${date.getUTCFullYear()}-${date.getUTCMonth()}-${date.getUTCDate()}`;
}

function dateLabel(ms: number): string {
  const date = beijing(ms);
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}

function timeLabel(ms: number, end = false): string {
  const date = beijing(ms);
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  if (end && hours === 0 && minutes === 0) return '24:00';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function periodDateLabel(period: MerchantSalePeriod): string {
  const lastIncludedDay = Math.max(period.start, period.end - 1);
  if (dayKey(period.start) === dayKey(lastIncludedDay)) return dateLabel(period.start);
  const start = beijing(period.start);
  const end = beijing(lastIncludedDay);
  if (start.getUTCFullYear() !== end.getUTCFullYear()) {
    return `${start.getUTCFullYear()}/${start.getUTCMonth() + 1}/${start.getUTCDate()}–${end.getUTCFullYear()}/${end.getUTCMonth() + 1}/${end.getUTCDate()}`;
  }
  if (start.getUTCMonth() !== end.getUTCMonth()) return `${dateLabel(period.start)}–${dateLabel(lastIncludedDay)}`;
  return `${start.getUTCMonth() + 1}月${start.getUTCDate()}–${end.getUTCDate()}日`;
}

type Props = {
  visible: boolean;
  item: MerchantGoodStat | null;
  range: MerchantStatsRange;
  periods: MerchantSalePeriod[];
  onClose: () => void;
};

export function MerchantStatDetailModal({ visible, item, range, periods, onClose }: Props) {
  const styles = useThemedStyles(makeStyles);
  const latestFirst = [...periods].reverse();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭商品统计明细" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.heading}>
            <View style={styles.headingText}>
              <Text style={styles.title}>{item?.label ?? '商品'}上架记录</Text>
              <Text style={styles.subtitle}>{RANGE_LABELS[range]} · 共 {periods.length} 次</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭" hitSlop={8} onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
            {latestFirst.length ? latestFirst.map((period, index) => (
              <View key={`${period.start}-${period.end}-${index}`} style={styles.periodRow}>
                <Text style={styles.periodLine} numberOfLines={1}>
                  <Text style={styles.date}>{periodDateLabel(period)} </Text>
                  <Text style={styles.time}>{timeLabel(period.start)}–{timeLabel(period.end, true)}</Text>
                </Text>
              </View>
            )) : <Text style={styles.empty}>这个筛选范围内没有上架记录。</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { width: '100%', maxWidth: 380, maxHeight: '82%', backgroundColor: t.colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: t.colors.lineSoft, padding: 18, ...t.shadows.overlay },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  headingText: { flex: 1 },
  title: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  subtitle: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700', marginTop: 3 },
  closeButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: t.colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: t.colors.inkSoft, fontSize: 24, lineHeight: 27, fontWeight: '600' },
  list: { flexGrow: 0 },
  listContent: { paddingBottom: 2 },
  periodRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.line, paddingVertical: 4 },
  periodLine: { flex: 1, color: t.colors.ink, fontSize: font.label, fontWeight: '800', fontVariant: ['tabular-nums'] },
  date: { color: t.colors.inkSoft, fontWeight: '700' },
  time: { color: t.colors.primaryDark, fontWeight: '900' },
  empty: { color: t.colors.muted, fontSize: font.label, textAlign: 'center', paddingVertical: 16 },
});
