import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { EggGlyph, EmptyState, Page, PageHeader, Panel, ProgressBar } from '../components/ui';
import { EggGridCard, EggListRow } from '../components/EggMatchViews';
import { EggQueryPanel } from '../components/EggQueryPanel';
import { useDashboardData, useEggResults } from '../context/AppContext';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { ResultsList } from '../components/ResultsList';
import { beginEntrance } from '../components/motion';

function inputKey(inputs: { height: string; weight: string; pool: string }): string {
  return `${inputs.height.trim()}|${inputs.weight.trim()}|${inputs.pool}`;
}

export default function EggQueryScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { eggResult, eggBusy } = useEggResults();
  const { eggProgress, eggProgressRatio } = useDashboardData();
  const params = useLocalSearchParams<{ height?: string; weight?: string; pool?: string }>();
  const initialInputs = useMemo(() => ({
    height: typeof params.height === 'string' ? params.height : '',
    weight: typeof params.weight === 'string' ? params.weight : '',
    pool: (params.pool === 'normal' || params.pool === 'same_ride' || params.pool === 'magic' ? params.pool : 'all') as 'all' | 'normal' | 'same_ride' | 'magic',
  }), [params.height, params.pool, params.weight]);
  const [inputs, setInputs] = useState(initialInputs);
  const [resultKey, setResultKey] = useState<string | null>(() => (
    initialInputs.height.trim() && initialInputs.weight.trim() ? inputKey(initialInputs) : null
  ));
  // 只有输入框里还是这次查询的参数时才展示结果；清空或改动输入后旧结果自动隐藏。
  const visibleResult = eggResult && resultKey && inputKey(inputs) === resultKey && inputs.height.trim() && inputs.weight.trim() ? eggResult : null;
  const [viewMode, setViewMode] = useState<'卡片' | '列表'>('卡片');
  const [showSize, setShowSize] = useState(true);
  const [gridWidth, setGridWidth] = useState(330);
  const prevHadResult = useRef<typeof eggResult>(null);
  // 查询期间保留上一次看到的结果（略暗），新结果到达后再整体替换。
  // 查询期间 eggResult 仍是上一次的结果（AppContext 不清空），输入框里的条件变了也继续显示它。
  const staleResult = eggBusy && !visibleResult ? eggResult : null;
  const displayResult = visibleResult ?? staleResult;
  const isStale = !visibleResult && Boolean(staleResult);
  const previousColumns = Math.max(3, Math.min(6, Math.floor(gridWidth / 150)));
  const previousCardWidth = (gridWidth - (previousColumns - 1) * 9) / previousColumns;
  const targetCardWidth = Math.max(84, previousCardWidth / 2);
  const columns = Math.max(1, Math.floor((gridWidth + 9) / (targetCardWidth + 9)));
  const cardWidth = Math.floor((gridWidth - (columns - 1) * 9) / columns);
  const matches = displayResult?.matches || [];

  useEffect(() => {
    // 新查询结果到达时打开进场动画窗口；结果直接留在当前页。
    if (visibleResult && (!prevHadResult.current || prevHadResult.current !== visibleResult)) beginEntrance(900);
    prevHadResult.current = visibleResult;
  }, [visibleResult]);

  return (
    <Page>
      <PageHeader title="查蛋鉴定" back />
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
            <EggQueryPanel initialQuery={initialInputs} onInputsChange={setInputs} onSuccess={() => setResultKey(inputKey(inputs))} />
            {eggBusy ? (
              <Panel style={styles.progressPanel}>
                <View style={styles.progressHead}>
                  <Text style={styles.progressText}>{eggProgress || '正在查询…'}</Text>
                  {eggProgressRatio !== null ? <Text style={styles.progressPercent}>{Math.round(eggProgressRatio * 100)}%</Text> : null}
                </View>
                {eggProgressRatio !== null ? <ProgressBar progress={eggProgressRatio} style={styles.progressBar} /> : null}
              </Panel>
            ) : null}
            {displayResult ? <>
              <Panel variant="hero" style={[styles.summary, isStale && styles.staleCard]}>
                <Text style={styles.summaryTitle}>找到 {matches.length} 个候选结果</Text>
                <Text style={styles.summarySubtitle}>{displayResult.sourceLabel}</Text>
                {isStale ? <Text style={styles.staleNote}>上次结果 · 正在查询新条件…</Text> : null}
                <View style={styles.sizeControl}>
                  <Text style={styles.sizeControlText}>大块头 / 小不点推测</Text>
                  <Switch value={showSize} onValueChange={setShowSize} trackColor={{ false: colors.line, true: colors.primaryBorder }} thumbColor={showSize ? colors.primary : '#fff'} ios_backgroundColor={colors.line} accessibilityLabel="显示大块头或小不点推测" />
                </View>
              </Panel>

              <View style={[styles.resultsPanel, styles.resultsTop, isStale && styles.staleCard]}>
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
          empty={displayResult ? <View style={[styles.resultRow, styles.emptyRow]}>
            <EmptyState icon={<EggGlyph size={40} />} title="没有匹配到候选精灵" hint="请核对输入或切换蛋的筛选条件。" />
          </View> : (
            <Panel style={styles.noResults}>
              <EmptyState icon={<EggGlyph size={40} />} title={eggBusy ? '正在查询' : '还没有查蛋结果'} hint={eggBusy ? '查询完成后将在这里显示结果。' : '在上方输入蛋的身高和体重即可查询。'} />
            </Panel>
          )}
          footer={displayResult ? <><View style={styles.resultsBottom} /><Text style={styles.notice}>{displayResult.notice}</Text></> : undefined}
        />
      </KeyboardAvoidingView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 18 },
  headerContent: { gap: 8 },
  summary: { padding: 11, borderRadius: radius.md },
  summaryTitle: { color: t.colors.primaryDark, fontSize: font.title, fontWeight: '900' },
  summarySubtitle: { color: t.colors.muted, fontSize: font.label, marginTop: 6 },
  staleCard: { opacity: 0.58 },
  staleNote: { color: t.colors.goldDark, fontSize: font.caption, fontWeight: '700', marginTop: 4 },
  progressPanel: { paddingVertical: 8, paddingHorizontal: 11 },
  progressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  progressText: { flex: 1, color: t.colors.inkSoft, fontSize: font.label, fontWeight: '700' },
  progressPercent: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '800', fontVariant: ['tabular-nums'] },
  progressBar: { marginTop: 7 },
  sizeControl: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.primaryBorder, paddingTop: 8, marginTop: 12 },
  sizeControlText: { color: t.colors.primaryDark, fontSize: font.body, fontWeight: '700' },
  resultsPanel: { borderRadius: radius.md, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.line, overflow: 'hidden' },
  resultsTop: { borderBottomWidth: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  resultRow: { paddingHorizontal: 11, backgroundColor: t.colors.cardGlass, borderLeftWidth: 1, borderRightWidth: 1, borderColor: t.colors.line },
  resultsBottom: { height: 11, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderTopWidth: 0, borderColor: t.colors.line, borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 11, paddingTop: 10, paddingBottom: 5 },
  resultsTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  resultsCount: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  resultsBody: { padding: 11 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 9, marginBottom: 13 },
  segment: { flexDirection: 'row', backgroundColor: t.colors.surfaceMuted, borderRadius: radius.sm, overflow: 'hidden' },
  segmentButton: { minWidth: 64, alignItems: 'center', paddingHorizontal: 15, paddingVertical: 10 },
  segmentActive: { backgroundColor: t.colors.primarySoft },
  segmentText: { fontSize: font.body, color: t.colors.muted, fontWeight: '700' },
  segmentTextActive: { color: t.colors.primaryDark, fontWeight: '900' },
  modelHint: { fontSize: font.caption, color: t.colors.muted },
  notice: { color: t.colors.muted, fontSize: font.caption, lineHeight: 16, paddingHorizontal: 5, marginTop: 12 },
  emptyRow: { alignItems: 'center', paddingVertical: 25 },
  noResults: { marginTop: 8, backgroundColor: 'transparent', borderWidth: 0 },
});
