import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useDashboardData, useEggHistory } from '../context/AppContext';
import { eggPoolOptions, EggPoolFilter } from '../rocom';
import { font, radius, Theme, useThemedStyles } from '../theme';
import { HistoryIcon } from './icons';
import { ActionButton, Chip, Panel, SectionTitle } from './ui';

type EggQueryInput = { height: string; weight: string; pool: EggPoolFilter };

// 中文输入法可能把小数点打成全角「。」或「．」，统一成 ASCII 句点。
const asciiDecimal = (value: string) => value.replace(/[。．]/g, '.');

export function EggQueryPanel({ initialQuery, onSuccess, onInputsChange }: { initialQuery?: EggQueryInput; onSuccess?: () => void; onInputsChange?: (inputs: EggQueryInput) => void }) {
  const styles = useThemedStyles(makeStyles);
  const { queryEgg, eggBusy, eggError, eggProgress } = useDashboardData();
  const { eggHistory } = useEggHistory();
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
      <SectionTitle
        title="输入蛋数据"
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={eggHistory.length ? `查看查蛋历史，共 ${eggHistory.length} 条` : '查看查蛋历史'}
            disabled={eggBusy}
            hitSlop={8}
            onPress={() => router.push('/egg-history')}
            style={({ pressed }) => [styles.historyButton, pressed && styles.historyButtonPressed, eggBusy && styles.historyButtonDisabled]}>
            <HistoryIcon size={17} />
          </Pressable>
        }
      />
      <Text style={styles.subheading}>输入精灵蛋显示的身高和体重</Text>
      <View style={styles.inputRow}>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>蛋身高 / m</Text>
          <TextInput value={height} onChangeText={(value) => { const next = asciiDecimal(value); setHeight(next); onInputsChange?.({ height: next, weight, pool }); }} editable={!eggBusy} style={[styles.input, focused === 'height' && styles.inputFocused]} placeholder="例如 0.23" placeholderTextColor={styles.inputPlaceholder.color} keyboardType="decimal-pad" returnKeyType="next" accessibilityLabel="孵蛋身高，米" onFocus={() => setFocused('height')} onBlur={() => setFocused(null)} />
        </View>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>蛋体重 / kg</Text>
          <TextInput value={weight} onChangeText={(value) => { const next = asciiDecimal(value); setWeight(next); onInputsChange?.({ height, weight: next, pool }); }} editable={!eggBusy} style={[styles.input, focused === 'weight' && styles.inputFocused]} placeholder="例如 1.28" placeholderTextColor={styles.inputPlaceholder.color} keyboardType="decimal-pad" returnKeyType="search" onSubmitEditing={() => void submit()} accessibilityLabel="孵蛋体重，千克" onFocus={() => setFocused('weight')} onBlur={() => setFocused(null)} />
        </View>
      </View>
      <View style={styles.poolRow}>
        {eggPoolOptions.map((option) => (
          <Chip key={option.key} label={option.label} selected={pool === option.key} disabled={eggBusy} onPress={() => { setPool(option.key); onInputsChange?.({ height, weight, pool: option.key }); }} />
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
  historyButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.primaryPale, borderWidth: 1, borderColor: t.colors.line },
  historyButtonPressed: { opacity: 0.6 },
  historyButtonDisabled: { opacity: 0.4 },
  note: { color: t.colors.subtle, fontSize: font.caption, textAlign: 'center', marginTop: 8 },
});
