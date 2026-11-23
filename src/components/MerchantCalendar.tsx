import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from './ui';
import { CalendarIcon } from './icons';
import { buildMonthGrid, CALENDAR_WEEKDAYS, monthLabel, shiftMonth } from '../merchant-calendar';
import { font, radius, Theme, useThemedStyles } from '../theme';

type Props = {
  visible: boolean;
  selected: string | null;
  /** 当前展示的月份（YYYY-MM），由页面控制，打开时重置 */
  month: string;
  onMonthChange: (month: string) => void;
  /** 北京时间今天（YYYY-MM-DD） */
  today: string;
  /** 有记录的日期（YYYY-MM-DD），只有这些天可选 */
  marked: Set<string>;
  earliest: string | null;
  latest: string | null;
  onSelect: (day: string) => void;
  onClear: () => void;
  onClose: () => void;
};

export function MerchantCalendar({ visible, selected, month, onMonthChange, today, marked, earliest, latest, onSelect, onClear, onClose }: Props) {
  const styles = useThemedStyles(makeStyles);
  const cells = useMemo(() => buildMonthGrid(month), [month]);
  const canGoPrev = !earliest || month > earliest.slice(0, 7);
  const canGoNext = !latest || month < latest.slice(0, 7);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭日期筛选" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.titleRow}>
            <View style={styles.titleIcon}><CalendarIcon size={18} /></View>
            <Text style={styles.title}>按日期查看</Text>
          </View>

          <View style={styles.monthRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="上个月"
              disabled={!canGoPrev}
              onPress={() => onMonthChange(shiftMonth(month, -1))}
              style={({ pressed }) => [styles.monthButton, !canGoPrev && styles.monthButtonDisabled, pressed && styles.pressed]}>
              <Text style={styles.monthArrow}>‹</Text>
            </Pressable>
            <Text style={styles.monthLabel}>{monthLabel(month)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="下个月"
              disabled={!canGoNext}
              onPress={() => onMonthChange(shiftMonth(month, 1))}
              style={({ pressed }) => [styles.monthButton, !canGoNext && styles.monthButtonDisabled, pressed && styles.pressed]}>
              <Text style={styles.monthArrow}>›</Text>
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {CALENDAR_WEEKDAYS.map((day) => <Text key={day} style={styles.weekday}>{day}</Text>)}
          </View>

          <View style={styles.grid}>
            {cells.map((cell, index) => {
              if (!cell.key) return <View key={`blank-${index}`} style={styles.cell} />;
              const available = marked.has(cell.key);
              const active = selected === cell.key;
              return (
                <Pressable
                  key={cell.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${monthLabel(month)}${cell.day}日${available ? '' : '，无记录'}`}
                  accessibilityState={{ selected: active, disabled: !available }}
                  disabled={!available}
                  onPress={() => onSelect(cell.key!)}
                  style={({ pressed }) => [styles.cell, active && styles.cellActive, !available && styles.cellDisabled, pressed && available && styles.pressed]}>
                  <Text style={[styles.day, active && styles.dayActive, cell.key === today && styles.dayToday, !available && styles.dayDisabled]}>{cell.day}</Text>
                  {available ? <View style={[styles.dot, active && styles.dotActive]} /> : null}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            {selected ? <View style={styles.action}><ActionButton title="清除筛选" tone="quiet" onPress={onClear} /></View> : null}
            <View style={styles.action}><ActionButton title="关闭" onPress={onClose} /></View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { width: '100%', maxWidth: 360, backgroundColor: t.colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: t.colors.lineSoft, padding: 18, ...t.shadows.overlay },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  titleIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.primaryPale },
  title: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  monthButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line },
  monthButtonDisabled: { opacity: 0.35 },
  monthArrow: { color: t.colors.ink, fontSize: 20, fontWeight: '800', marginTop: -2 },
  monthLabel: { color: t.colors.ink, fontSize: font.body, fontWeight: '900', fontVariant: ['tabular-nums'] },
  weekRow: { flexDirection: 'row', marginTop: 12, marginBottom: 2 },
  weekday: { flex: 1, textAlign: 'center', color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  cellActive: { backgroundColor: t.colors.primary },
  cellDisabled: {},
  day: { color: t.colors.ink, fontSize: font.label, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dayActive: { color: t.colors.onPrimary, fontWeight: '900' },
  dayToday: { textDecorationLine: 'underline' },
  dayDisabled: { color: t.colors.line, fontWeight: '500' },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 3, backgroundColor: t.colors.primary },
  dotActive: { backgroundColor: t.colors.onPrimary },
  actions: { flexDirection: 'row', gap: 9, marginTop: 12 },
  action: { flex: 1 },
  pressed: { opacity: 0.7 },
});