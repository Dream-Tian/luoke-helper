import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useDashboardData } from '../context/AppContext';
import { eggPoolOptions, EggPoolFilter } from '../rocom';
import { colors } from '../theme';
import { ActionButton, Panel, SectionTitle } from './ui';

type EggQueryInput = { height: string; weight: string; pool: EggPoolFilter };

export function EggQueryPanel({ initialQuery, onSuccess }: { initialQuery?: EggQueryInput; onSuccess?: () => void }) {
  const { queryEgg, eggBusy, eggError, eggProgress } = useDashboardData();
  const [height, setHeight] = useState(initialQuery?.height || '');
  const [weight, setWeight] = useState(initialQuery?.weight || '');
  const [pool, setPool] = useState<EggPoolFilter>(initialQuery?.pool || 'all');

  const submit = async () => {
    if (eggBusy) return;
    if (await queryEgg(height, weight, pool)) {
      Keyboard.dismiss();
      onSuccess?.();
    }
  };

  return (
    <Panel style={styles.panel}>
      <View style={styles.heading}>
        <View style={styles.headingCopy}>
          <SectionTitle title="查蛋鉴定" detail="按尺寸反查精灵" />
          <Text style={styles.subheading}>输入精灵蛋显示的身高和体重</Text>
        </View>
        <View style={styles.badge}><Text style={styles.badgeText}>✦</Text></View>
      </View>
      <View style={styles.inputRow}>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>蛋身高 / m</Text>
          <TextInput value={height} onChangeText={setHeight} editable={!eggBusy} style={styles.input} placeholder="例如 0.23" placeholderTextColor="#a6a6b0" keyboardType="decimal-pad" returnKeyType="next" accessibilityLabel="孵蛋身高，米" />
        </View>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>蛋体重 / kg</Text>
          <TextInput value={weight} onChangeText={setWeight} editable={!eggBusy} style={styles.input} placeholder="例如 1.28" placeholderTextColor="#a6a6b0" keyboardType="decimal-pad" returnKeyType="search" onSubmitEditing={() => void submit()} accessibilityLabel="孵蛋体重，千克" />
        </View>
      </View>
      <View style={styles.poolRow}>
        {eggPoolOptions.map((option) => (
          <Pressable key={option.key} accessibilityRole="button" accessibilityState={{ selected: pool === option.key }} disabled={eggBusy} onPress={() => setPool(option.key)} style={[styles.poolChip, pool === option.key && styles.poolChipActive]}>
            <Text style={[styles.poolText, pool === option.key && styles.poolTextActive]}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
      {eggError ? <Text accessibilityRole="alert" style={styles.errorText}>{eggError}</Text> : null}
      <ActionButton title={eggBusy ? eggProgress || '查询中…' : '开始查蛋'} onPress={() => void submit()} disabled={eggBusy} />
      <Text style={styles.note}>按蛋的尺寸范围查找候选；范围重叠时无法确定孵化结果。</Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 14 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headingCopy: { flex: 1 },
  subheading: { color: colors.muted, fontSize: 10, marginTop: 4 },
  badge: { width: 35, height: 35, borderRadius: 12, backgroundColor: colors.cream, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#da9b32', fontSize: 20, fontWeight: '900' },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 11 },
  inputGroup: { flex: 1 },
  inputLabel: { color: '#6f7380', fontSize: 10, fontWeight: '800', marginBottom: 5 },
  input: { minHeight: 43, borderWidth: 1, borderColor: '#e2e3ea', borderRadius: 11, backgroundColor: '#fbfbfd', paddingHorizontal: 11, color: colors.ink, fontSize: 15, fontWeight: '700' },
  errorText: { color: colors.red, fontSize: 11, lineHeight: 16, marginTop: -4, marginBottom: 8 },
  poolRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 11 },
  poolChip: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: '#f2f1f6' },
  poolChipActive: { backgroundColor: colors.lavender },
  poolText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  poolTextActive: { color: colors.purple },
  note: { color: '#a0a2ab', fontSize: 9, textAlign: 'center', marginTop: 8 },
});
