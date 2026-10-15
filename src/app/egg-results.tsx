import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { AppTabBar, EggGlyph, Page, PageHeader, Panel } from '../components/ui';
import { EggGridCard, EggListRow } from '../components/EggMatchViews';
import { EggQueryPanel } from '../components/EggQueryPanel';
import { useEggResults, useSettingsActions } from '../context/AppContext';
import { colors } from '../theme';
import { ResultsList } from '../components/ResultsList';
import { beginEntrance } from '../components/motion';

export default function EggResultsScreen() {
  const { openSettings } = useSettingsActions();
  const { eggResult, eggBusy } = useEggResults();
  const [viewMode, setViewMode] = useState<'卡片' | '列表'>('卡片');
  const [showSize, setShowSize] = useState(true);
  const [gridWidth, setGridWidth] = useState(330);
  const prevHadResult = useRef<typeof eggResult>(null);
  const previousColumns = Math.max(3, Math.min(6, Math.floor(gridWidth / 150)));
  const previousCardWidth = (gridWidth - (previousColumns - 1) * 9) / previousColumns;
  const targetCardWidth = Math.max(84, previousCardWidth / 2);
  const columns = Math.max(1, Math.floor((gridWidth + 9) / (targetCardWidth + 9)));
  const cardWidth = Math.floor((gridWidth - (columns - 1) * 9) / columns);
  const matches = eggResult?.matches || [];

  useEffect(() => {
    // 新查询结果到达时打开进场动画窗口；重新查询替换结果同样入场。
    if (eggResult && (!prevHadResult.current || prevHadResult.current !== eggResult)) beginEntrance(900);
    prevHadResult.current = eggResult;
  }, [eggResult]);

  return (
    <Page>
      <PageHeader title="查蛋鉴定结果" back onSettings={openSettings} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ResultsList
        items={matches}
        columns={viewMode === '卡片' ? columns : 1}
        itemKey={(item) => item.eggConfId}
        renderItem={(item) => viewMode === '卡片' ? <EggGridCard item={item} width={cardWidth} showSize={showSize} /> : <EggListRow item={item} showSize={showSize} />}
        columnGap={9}
        rowGap={viewMode === '卡片' ? 10 : 0}
        rowStyle={styles.resultRow}
        contentContainerStyle={styles.scrollContent}
        onLayout={(event) => setGridWidth(Math.max(1, event.nativeEvent.layout.width - 48))}
        header={<View style={styles.headerContent}>
          <EggQueryPanel initialQuery={eggResult ? { height: String(eggResult.heightMeters), weight: String(eggResult.weightKg), pool: eggResult.poolFilter } : undefined} />
          {eggResult ? <>
            <Panel style={styles.summary}>
              <Text style={styles.summaryTitle}>找到 {matches.length} 个候选结果</Text>
              <Text style={styles.summarySubtitle}>{eggResult.sourceLabel}</Text>
              <View style={styles.sizeControl}>
                <Text style={styles.sizeControlText}>大块头 / 小不点推测</Text>
                <Switch value={showSize} onValueChange={setShowSize} trackColor={{ false: colors.line, true: colors.primaryBorder }} thumbColor={showSize ? colors.primary : '#fff'} ios_backgroundColor={colors.line} accessibilityLabel="显示大块头或小不点推测" />
              </View>
            </Panel>

            <View style={[styles.resultsPanel, styles.resultsTop]}>
              <View style={styles.resultsHeader}><Text style={styles.resultsTitle}>可能孵化的精灵</Text><Text style={styles.resultsCount}>{matches.length} 个</Text></View>
              <View style={styles.resultsBody}>
                <View style={styles.toolbar}>
                  <View style={styles.segment}>
                    {(['卡片', '列表'] as const).map((mode) => (
                      <Pressable key={mode} onPress={() => setViewMode(mode)} accessibilityRole="button" accessibilityState={{ selected: mode === viewMode }} style={[styles.segmentButton, mode === viewMode && styles.segmentActive]}>
                        <Text style={[styles.segmentText, mode === viewMode && styles.segmentTextActive]}>{mode}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.modelHint}>模型推测 · 供参考</Text>
                </View>
              </View>
            </View>
          </> : null}
        </View>}
        empty={eggResult ? <View style={[styles.resultRow, styles.emptyState]}>
          <EggGlyph size={40} />
          <Text style={styles.emptyTitle}>没有匹配到候选精灵</Text>
          <Text style={styles.emptyCopy}>请核对输入或切换蛋的筛选条件。</Text>
        </View> : (
          <Panel style={[styles.emptyState, styles.noResults]}>
            <EggGlyph size={40} />
            <Text style={styles.emptyTitle}>{eggBusy ? '正在查询' : '还没有查蛋结果'}</Text>
            <Text style={styles.emptyCopy}>{eggBusy ? '查询完成后将在这里显示结果。' : '在上方输入蛋的身高和体重即可查询。'}</Text>
          </Panel>
        )}
        footer={eggResult ? <><View style={styles.resultsBottom} /><Text style={styles.notice}>{eggResult.notice}</Text></> : undefined}
      />
      </KeyboardAvoidingView>
      <AppTabBar />
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 18 },
  headerContent: { gap: 12 },
  summary: { padding: 14, borderRadius: 17 },
  summaryTitle: { color: colors.ink, fontSize: 18, fontWeight: '900' },
  summarySubtitle: { color: colors.muted, fontSize: 11, marginTop: 6 },
  sizeControl: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 6, marginTop: 10 },
  sizeControlText: { color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
  resultsPanel: { borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  resultsTop: { borderBottomWidth: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  resultRow: { paddingHorizontal: 11, backgroundColor: colors.card, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.line },
  resultsBottom: { height: 11, backgroundColor: colors.card, borderWidth: 1, borderTopWidth: 0, borderColor: colors.line, borderBottomLeftRadius: 17, borderBottomRightRadius: 17 },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 14, paddingBottom: 5 },
  resultsTitle: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  resultsCount: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  resultsBody: { padding: 11 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 9, marginBottom: 13 },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: 9, overflow: 'hidden' },
  segmentButton: { minWidth: 64, alignItems: 'center', paddingHorizontal: 15, paddingVertical: 10 },
  segmentActive: { backgroundColor: colors.primarySoft },
  segmentText: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  segmentTextActive: { color: colors.primaryDark, fontWeight: '900' },
  modelHint: { fontSize: 10, color: colors.muted },
  notice: { color: colors.muted, fontSize: 10, lineHeight: 16, paddingHorizontal: 5, marginTop: 12 },
  emptyState: { alignItems: 'center', paddingVertical: 25, gap: 8 },
  noResults: { marginTop: 12 },
  emptyTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  emptyCopy: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginBottom: 4 },
});
