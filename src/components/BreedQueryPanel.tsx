import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useDashboardData } from '../context/AppContext';
import { BreedGender } from '../rocom';
import { colors } from '../theme';
import { ActionButton, Panel, SectionTitle } from './ui';

function GenderIcon({ gender }: { gender: BreedGender }) {
  const color = gender === '雄性' ? '#4b82d8' : '#d66fa1';
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" accessibilityLabel={gender}>
      {gender === '雄性' ? (
        <>
          <Circle cx={9} cy={15} r={5.2} fill="none" stroke={color} strokeWidth={1.9} />
          <Path d="M13 11 20 4M15 4h5v5" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <Circle cx={12} cy={8} r={4.7} fill="none" stroke={color} strokeWidth={1.9} />
          <Path d="M12 12.7V21M8.5 18h7" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}

export function BreedQueryPanel({ initialName, initialGender, onSuccess }: { initialName?: string; initialGender?: BreedGender; onSuccess?: () => void }) {
  const { queryBreed, breedBusy, breedError, breedProgress } = useDashboardData();
  const [name, setName] = useState(initialName || '');
  const [gender, setGender] = useState<BreedGender | undefined>(initialGender);

  const submit = async () => {
    if (breedBusy) return;
    if (await queryBreed(name, gender)) {
      Keyboard.dismiss();
      onSuccess?.();
    }
  };

  return (
    <Panel style={styles.panel}>
      <View style={styles.heading}>
        <View style={styles.headingCopy}>
          <SectionTitle title="查可繁殖精灵" detail="按名称查询共享蛋组" />
          <Text style={styles.subheading}>输入精灵名称，查看同蛋组的精灵</Text>
        </View>
        <View style={styles.badge}><Text style={styles.badgeText}>♧</Text></View>
      </View>
      <TextInput
        value={name}
        onChangeText={setName}
        editable={!breedBusy}
        style={styles.input}
        placeholder="例如 布鲁斯"
        placeholderTextColor="#a6a6b0"
        returnKeyType="search"
        onSubmitEditing={() => void submit()}
        accessibilityLabel="精灵名称"
      />
      <View style={styles.genderLine}>
        <Text style={styles.genderLabel}>查询精灵性别</Text>
        <View style={styles.genderRow}>
          {(['雄性', '雌性'] as const).map((option) => (
            <Pressable key={option} accessibilityRole="button" accessibilityLabel={option} accessibilityState={{ selected: gender === option }} disabled={breedBusy} onPress={() => setGender(option)} style={[styles.genderChip, gender === option && (option === '雄性' ? styles.genderMaleActive : styles.genderFemaleActive)]}>
              <GenderIcon gender={option} />
            </Pressable>
          ))}
        </View>
      </View>
      {breedError ? <Text accessibilityRole="alert" style={styles.errorText}>{breedError}</Text> : null}
      <ActionButton title={breedBusy ? breedProgress || '查询中…' : '查询可繁殖精灵'} onPress={() => void submit()} disabled={breedBusy} />
      <Text style={styles.note}>按共享蛋组筛选，不代表已确认性别或特殊繁殖条件。</Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 14 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headingCopy: { flex: 1 },
  subheading: { color: colors.muted, fontSize: 10, marginTop: 4 },
  badge: { width: 35, height: 35, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.green, fontSize: 20, fontWeight: '900' },
  input: { minHeight: 43, borderWidth: 1, borderColor: '#e2e3ea', borderRadius: 11, backgroundColor: '#fbfbfd', paddingHorizontal: 11, color: colors.ink, fontSize: 15, fontWeight: '700', marginTop: 12, marginBottom: 10 },
  genderLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 },
  genderLabel: { color: '#6f7380', fontSize: 10, fontWeight: '800' },
  genderRow: { flexDirection: 'row', gap: 6 },
  genderChip: { width: 38, height: 32, borderRadius: 9, backgroundColor: '#f2f1f5', alignItems: 'center', justifyContent: 'center' },
  genderMaleActive: { backgroundColor: '#eaf2ff', borderWidth: 1, borderColor: '#bfd4f5' },
  genderFemaleActive: { backgroundColor: '#fff0f6', borderWidth: 1, borderColor: '#f0c4d8' },
  errorText: { color: colors.red, fontSize: 11, lineHeight: 16, marginTop: -3, marginBottom: 8 },
  note: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 8 },
});
