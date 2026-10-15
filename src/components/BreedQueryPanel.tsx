import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useDashboardData } from '../context/AppContext';
import { BreedGender } from '../rocom';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { ActionButton, Panel, SectionTitle } from './ui';

function GenderIcon({ gender }: { gender: BreedGender }) {
  const { colors } = useTheme();
  const color = gender === '雄性' ? colors.primary : colors.rose;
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
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { queryBreed, breedBusy, breedError, breedProgress } = useDashboardData();
  const [name, setName] = useState(initialName || '');
  const [gender, setGender] = useState<BreedGender | undefined>(initialGender);
  const [nameFocused, setNameFocused] = useState(false);

  const submit = async () => {
    if (breedBusy) return;
    if (await queryBreed(name, gender)) {
      Keyboard.dismiss();
      onSuccess?.();
    }
  };

  return (
    <Panel style={styles.panel}>
      <SectionTitle title="查可繁殖精灵" />
      <Text style={styles.subheading}>输入精灵名称，查看同蛋组的精灵</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        editable={!breedBusy}
        style={[styles.input, nameFocused && styles.inputFocused]}
        onFocus={() => setNameFocused(true)}
        onBlur={() => setNameFocused(false)}
        placeholder="例如 布鲁斯"
        placeholderTextColor={colors.subtle}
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

const makeStyles = (t: Theme) => StyleSheet.create({
  panel: { padding: 14 },
  subheading: { color: t.colors.muted, fontSize: font.label, marginTop: 4 },
  input: { minHeight: 44, borderWidth: 1, borderColor: t.colors.line, borderRadius: radius.sm, backgroundColor: t.colors.surface, paddingHorizontal: 11, color: t.colors.ink, fontSize: font.subtitle, fontWeight: '700', marginTop: 12, marginBottom: 10 },
  inputFocused: { borderColor: t.colors.primary, backgroundColor: t.colors.card },
  genderLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 },
  genderLabel: { color: t.colors.inkSoft, fontSize: font.label, fontWeight: '800' },
  genderRow: { flexDirection: 'row', gap: 6 },
  genderChip: { width: 38, height: 32, borderRadius: radius.sm, backgroundColor: t.colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  genderMaleActive: { backgroundColor: t.colors.primarySoft, borderWidth: 1, borderColor: t.colors.primaryBorder },
  genderFemaleActive: { backgroundColor: t.colors.roseSoft, borderWidth: 1, borderColor: t.colors.roseBorder },
  errorText: { color: t.colors.red, fontSize: font.label, lineHeight: 16, marginTop: -3, marginBottom: 8 },
  note: { color: t.colors.muted, fontSize: font.caption, lineHeight: 15, marginTop: 8 },
});
