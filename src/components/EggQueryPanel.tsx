import React, { useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { useDashboardData } from '../context/AppContext';
import { eggPoolOptions, EggPoolFilter } from '../rocom';
import { font, radius, Theme, useThemedStyles } from '../theme';
import { ActionButton, Chip, Panel, SectionTitle } from './ui';

type EggQueryInput = { height: string; weight: string; pool: EggPoolFilter };

export function EggQueryPanel({ initialQuery, onSuccess }: { initialQuery?: EggQueryInput; onSuccess?: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const { queryEgg, eggBusy, eggError, eggProgress } = useDashboardData();
  const [height, setHeight] = useState(initialQuery?.height || '');
  const [weight, setWeight] = useState(initialQuery?.weight || '');
  const [pool, setPool] = useState<EggPoolFilter>(initialQuery?.pool || 'all');
  const [focused, setFocused] = useState<'height' | 'weight' | null>(null);

  const submit = async () => {
    if (eggBusy) return;
    if (await queryEgg(height, weight, pool)) {
      Keyboard.dismiss();
      onSuccess?.();
    }
  };

  return (
    <Panel style={styles.panel}>
      <SectionTitle title="查蛋鉴定" />
      <Text style={styles.subheading}>输入精灵蛋显示的身高和体重</Text>
      <View style={styles.inputRow}>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>蛋身高 / m</Text>
          <TextInput value={height} onChangeText={setHeight} editable={!eggBusy} style={[styles.input, focused === 'height' && styles.inputFocused]} placeholder="例如 0.23" placeholderTextColor={styles.inputPlaceholder.color} keyboardType="decimal-pad" returnKeyType="next" accessibilityLabel="孵蛋身高，米" onFocus={() => setFocused('height')} onBlur={() => setFocused(null)} />
        </View>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>蛋体重 / kg</Text>
          <TextInput value={weight} onChangeText={setWeight} editable={!eggBusy} style={[styles.input, focused === 'weight' && styles.inputFocused]} placeholder="例如 1.28" placeholderTextColor={styles.inputPlaceholder.color} keyboardType="decimal-pad" returnKeyType="search" onSubmitEditing={() => void submit()} accessibilityLabel="孵蛋体重，千克" onFocus={() => setFocused('weight')} onBlur={() => setFocused(null)} />
        </View>
      </View>
      <View style={styles.poolRow}>
        {eggPoolOptions.map((option) => (
          <Chip key={option.key} label={option.label} selected={pool === option.key} disabled={eggBusy} onPress={() => setPool(option.key)} />
        ))}
      </View>
      {eggError ? <Text accessibilityRole="alert" style={styles.errorText}>{eggError}</Text> : null}
      <ActionButton title={eggBusy ? eggProgress || '查询中…' : '开始查蛋'} onPress={() => void submit()} disabled={eggBusy} />
      <Text style={styles.note}>按蛋的尺寸范围查找候选；范围重叠时无法确定孵化结果。</Text>
    </Panel>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  panel: { padding: 14 },
  subheading: { color: t.colors.muted, fontSize: font.label, marginTop: 4 },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 11 },
  inputGroup: { flex: 1 },
  inputLabel: { color: t.colors.inkSoft, fontSize: font.label, fontWeight: '800', marginBottom: 5 },
  input: { minHeight: 44, borderWidth: 1, borderColor: t.colors.line, borderRadius: radius.sm, backgroundColor: t.colors.surface, paddingHorizontal: 11, color: t.colors.ink, fontSize: font.subtitle, fontWeight: '700' },
  inputFocused: { borderColor: t.colors.primary, backgroundColor: t.colors.card },
  inputPlaceholder: { color: t.colors.subtle },
  errorText: { color: t.colors.red, fontSize: font.label, lineHeight: 16, marginTop: -4, marginBottom: 8 },
  poolRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 11 },
  note: { color: t.colors.subtle, fontSize: font.caption, textAlign: 'center', marginTop: 8 },
});
