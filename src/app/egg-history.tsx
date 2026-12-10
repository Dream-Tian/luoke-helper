import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ActionButton, ChevronRight, EmptyState, Page, PageHeader, Panel } from '../components/ui';
import { HistoryIcon, TrashIcon } from '../components/icons';
import { useEggHistory } from '../context/AppContext';
import { EGG_HISTORY_LIMIT, EggHistoryEntry, formatEggHistoryTime } from '../egg-history';
import { eggPoolOptions, EggPoolFilter } from '../rocom';
import { font, radius, Theme, useThemedStyles } from '../theme';

function poolLabel(pool: EggPoolFilter): string {
  return eggPoolOptions.find((option) => option.key === pool)?.label || '不限';
}

function formatSize(value: number): string {
  return String(value);
}

function candidateLabel(entry: EggHistoryEntry): string {
  if (!entry.result.matches.length) return '没有匹配到候选精灵';
  const names = entry.result.matches.slice(0, 3).map((match) => match.name);
  return `${names.join('、')}${entry.result.matches.length > names.length ? ` 等 ${entry.result.matches.length} 个` : ''}`;
}

export default function EggHistoryScreen() {
  const styles = useThemedStyles(makeStyles);
  const { eggHistory, eggHistoryError, selectEggHistoryEntry, deleteEggHistoryEntry, clearEggHistory, retryEggHistory } = useEggHistory();
  const [now] = useState(() => Date.now());

  const openEntry = (entry: EggHistoryEntry) => {
    selectEggHistoryEntry(entry);
    router.push({ pathname: '/egg-query', params: { height: String(entry.result.heightMeters), weight: String(entry.result.weightKg), pool: entry.result.poolFilter } });
  };

  const confirmDelete = (entry: EggHistoryEntry) => {
    Alert.alert('删除这条记录？', `${formatSize(entry.result.heightMeters)} m · ${formatSize(entry.result.weightKg)} kg 的查蛋结果将从本机删除。`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => void deleteEggHistoryEntry(entry.id) },
    ]);
  };

  const confirmClear = () => {
    Alert.alert('清空查蛋历史？', `将删除本机保存的 ${eggHistory.length} 条查蛋记录，且无法恢复。`, [
      { text: '取消', style: 'cancel' },
      { text: '清空', style: 'destructive', onPress: () => void clearEggHistory() },
    ]);
  };

  return (
    <Page>
      <PageHeader title="查蛋历史" back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {eggHistory.length ? (
          <>
            <Panel variant="hero" style={styles.summary}>
              <View style={styles.summaryText}>
                <Text style={styles.summaryTitle}>共 {eggHistory.length} 条记录</Text>
                <Text style={styles.summaryHint}>最近一次 {formatEggHistoryTime(eggHistory[0].createdAt, now)} · 只保存在本机</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="清空查蛋历史" hitSlop={6} onPress={confirmClear} style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}>
                <Text style={styles.clearText}>清空</Text>
              </Pressable>
            </Panel>

            <View style={styles.list}>
              {eggHistory.map((entry) => (
                <Pressable
                  key={entry.id}
                  accessibilityRole="button"
                  accessibilityLabel={`查看 ${formatSize(entry.result.heightMeters)} 米 ${formatSize(entry.result.weightKg)} 千克的查蛋结果，找到 ${entry.result.matches.length} 个候选`}
                  onPress={() => openEntry(entry)}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
                  <View style={styles.rowIcon}><HistoryIcon size={19} /></View>
                  <View style={styles.rowBody}>
                    <View style={styles.rowTitleLine}>
                      <Text style={styles.queryText} numberOfLines={1}>{formatSize(entry.result.heightMeters)} m · {formatSize(entry.result.weightKg)} kg</Text>
                      <View style={styles.poolChip}><Text style={styles.poolText}>{poolLabel(entry.result.poolFilter)}</Text></View>
                    </View>
                    <Text style={styles.metaText}>{formatEggHistoryTime(entry.createdAt, now)} · 找到 {entry.result.matches.length} 个候选</Text>
                    <Text style={styles.candidateText} numberOfLines={1}>{candidateLabel(entry)}</Text>
                  </View>
                  <View style={styles.rowActions}>
                    <Pressable accessibilityRole="button" accessibilityLabel="删除这条记录" hitSlop={8} onPress={(event) => { event.stopPropagation(); confirmDelete(entry); }} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
                      <TrashIcon size={16} />
                    </Pressable>
                    <ChevronRight size={15} />
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          !eggHistoryError && <Panel style={styles.emptyPanel}>
            <EmptyState
              icon={<HistoryIcon size={40} />}
              title="还没有查蛋记录"
              hint="完成一次查蛋后，结果会自动保存在这里，可随时回看。"
              action={<ActionButton title="去查蛋" tone="soft" compact onPress={() => router.navigate('/')} />}
            />
          </Panel>
        )}

        {eggHistoryError ? <Panel>
          <Text accessibilityRole="alert" style={styles.errorText}>{eggHistoryError}</Text>
          <ActionButton title="重新读取" compact onPress={() => void retryEggHistory()} />
        </Panel> : null}
        <Text style={styles.note}>历史记录只保存在本机。相同身高、体重和筛选条件会合并为最新一条，最多保留 {EGG_HISTORY_LIMIT} 条。</Text>
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 24, gap: 11 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  summaryText: { flex: 1 },
  summaryTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  summaryHint: { color: t.colors.muted, fontSize: font.label, marginTop: 4 },
  clearButton: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line },
  clearText: { color: t.colors.red, fontSize: font.label, fontWeight: '800' },
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.cardGlassBorder },
  rowPressed: { backgroundColor: t.colors.primarySoft },
  rowIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  queryText: { flexShrink: 1, color: t.colors.ink, fontSize: font.subtitle, fontWeight: '800', fontVariant: ['tabular-nums'] },
  poolChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: t.colors.primarySoft },
  poolText: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '800' },
  metaText: { color: t.colors.muted, fontSize: font.caption, marginTop: 3 },
  candidateText: { color: t.colors.inkSoft, fontSize: font.label, marginTop: 3 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconButton: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.55 },
  emptyPanel: { marginTop: 2 },
  errorText: { color: t.colors.red, fontSize: font.label, lineHeight: 16, paddingHorizontal: 4 },
  note: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 15, textAlign: 'center', paddingHorizontal: 4 },
});
