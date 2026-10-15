import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { AppTabBar, EggGlyph, Page, PageHeader, Panel } from '../components/ui';
import { BreedQueryPanel } from '../components/BreedQueryPanel';
import { EggBreedCard, EggBreedRow } from '../components/EggBreedViews';
import { useEggBreedResults } from '../context/AppContext';
import { colors } from '../theme';
import { ResultsList } from '../components/ResultsList';
import { useEggCollection } from '../hooks/useEggCollection';
import { filterBreedMatches, toggleMissingShinyEggOnly, toggleShinyOnly } from '../breed-shiny-filter';
import { beginEntrance } from '../components/motion';

export default function BreedResultsScreen() {
  const { breedResult, breedBusy } = useEggBreedResults();
  const { counts: shinyEggCounts, ready: shinyEggsReady, busy: shinyEggBusy, error: shinyEggError } = useEggCollection();
  const [viewMode, setViewMode] = useState<'卡片' | '列表'>('卡片');
  const [shinyFilters, setShinyFilters] = useState({ shinyOnly: false, missingShinyEggOnly: false });
  const { shinyOnly, missingShinyEggOnly } = shinyFilters;
  const [gridWidth, setGridWidth] = useState(330);
  const prevHadResult = useRef<typeof breedResult>(null);
  const columns = Math.max(3, Math.min(5, Math.floor((gridWidth + 7) / 105)));
  const cardWidth = Math.floor((gridWidth - (columns - 1) * 7) / columns);
  const matches = useMemo(() => breedResult
    ? filterBreedMatches(breedResult.matches, shinyFilters, shinyEggCounts)
    : [], [breedResult, shinyEggCounts, shinyFilters]);

  useEffect(() => {
    // 新查询结果到达时打开进场动画窗口；筛选切换不重播。
    if (breedResult && prevHadResult.current !== breedResult) beginEntrance(900);
    prevHadResult.current = breedResult;
  }, [breedResult]);

  return (
    <Page>
      <PageHeader title="可繁殖精灵" back />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ResultsList
          items={matches}
          columns={viewMode === '卡片' ? columns : 1}
          itemKey={(item) => item.eggConfId}
          renderItem={(item) => viewMode === '卡片' ? <EggBreedCard item={item} width={cardWidth} /> : <EggBreedRow item={item} />}
          columnGap={7}
          rowGap={viewMode === '卡片' ? 8 : 0}
          rowStyle={styles.resultRow}
          contentContainerStyle={styles.scrollContent}
          onLayout={(event) => setGridWidth(Math.max(1, event.nativeEvent.layout.width - 42))}
          header={<View style={styles.headerContent}>
            <BreedQueryPanel initialName={breedResult?.query} initialGender={breedResult?.gender} />
            {breedResult ? <>
              <Panel style={styles.summary}>
                <Text style={styles.summaryTitle}>{breedResult.targetName} 的可繁殖对象</Text>
                <Text style={styles.summarySubtitle}>查询性别：{breedResult.gender} · 配对需要：{breedResult.partnerGender}</Text>
                <Text style={styles.summaryGroups}>蛋组：{breedResult.targetGroups.join(' / ')}</Text>
                <Text style={styles.summaryCount}>共找到 {matches.length} 个精灵形态</Text>
                <View style={styles.shinyFilter}>
                  <View style={styles.shinyFilterCopy}>
                    <Text style={styles.shinyFilterTitle}>筛选出有异色的</Text>
                    <Text style={styles.shinyFilterHint}>只显示图鉴标记可出异色的精灵</Text>
                  </View>
                  <Switch value={shinyOnly} onValueChange={(value) => setShinyFilters((current) => toggleShinyOnly(current, value))} trackColor={{ false: colors.line, true: colors.primaryBorder }} thumbColor={shinyOnly ? colors.primary : '#fff'} accessibilityLabel="筛选出有异色的精灵" />
                </View>
                <View style={styles.shinyFilter}>
                  <View style={styles.shinyFilterCopy}>
                    <Text style={styles.shinyFilterTitle}>筛选没有对应异色蛋的精灵</Text>
                    <Text style={styles.shinyFilterHint}>{shinyEggError ? '无法读取收集记录，请重新进入页面重试' : !shinyEggsReady || shinyEggBusy ? '正在读取异色蛋收集记录…' : '仅显示有异色且尚未收集对应异色蛋的精灵'}</Text>
                  </View>
                  <Switch value={missingShinyEggOnly} onValueChange={(value) => setShinyFilters((current) => toggleMissingShinyEggOnly(current, value))} disabled={!shinyEggsReady || shinyEggBusy || Boolean(shinyEggError)} trackColor={{ false: colors.line, true: colors.primaryBorder }} thumbColor={missingShinyEggOnly ? colors.primary : '#fff'} accessibilityLabel="筛选没有对应异色蛋的精灵" />
                </View>
              </Panel>
              <View style={[styles.resultsPanel, styles.resultsTop]}>
                <View style={styles.resultsHeader}><Text style={styles.resultsTitle}>共享蛋组</Text><Text style={styles.resultsCount}>{matches.length} 个</Text></View>
                <View style={styles.resultsBody}>
                  <View style={styles.toolbar}>
                    <View style={styles.segment}>
                      {(['卡片', '列表'] as const).map((mode) => (
                        <Pressable key={mode} onPress={() => setViewMode(mode)} accessibilityRole="button" accessibilityState={{ selected: mode === viewMode }} style={[styles.segmentButton, mode === viewMode && styles.segmentActive]}>
                          <Text style={[styles.segmentText, mode === viewMode && styles.segmentTextActive]}>{mode}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <Text style={styles.modelHint}>按蛋组匹配</Text>
                  </View>
                </View>
              </View>
            </> : null}
          </View>}
          empty={breedResult ? <View style={[styles.resultRow, styles.emptyState]}><EggGlyph size={40} /><Text style={styles.emptyTitle}>{breedResult.matches.length === 0 ? '没有找到共享蛋组的精灵' : '没有符合筛选条件的精灵'}</Text></View> : (
            <Panel style={[styles.emptyState, styles.noResults]}>
              <EggGlyph size={40} />
              <Text style={styles.emptyTitle}>{breedBusy ? '正在查询' : '还没有查询结果'}</Text>
              <Text style={styles.emptyCopy}>{breedBusy ? '查询完成后将在这里显示结果。' : '在上方输入精灵名称即可查询。'}</Text>
            </Panel>
          )}
          footer={breedResult ? <><View style={styles.resultsBottom} /><Text style={styles.notice}>{breedResult.notice}</Text></> : undefined}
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
  summarySubtitle: { color: colors.greenDark, fontSize: 12, fontWeight: '800', marginTop: 6 },
  summaryGroups: { color: colors.muted, fontSize: 11, marginTop: 4 },
  summaryCount: { color: colors.muted, fontSize: 10, marginTop: 5 },
  shinyFilter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 7, marginTop: 8 },
  shinyFilterCopy: { flex: 1 },
  shinyFilterTitle: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  shinyFilterHint: { color: colors.muted, fontSize: 9, marginTop: 2 },
  resultsPanel: { borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  resultsTop: { borderBottomWidth: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  resultRow: { paddingHorizontal: 8, backgroundColor: colors.card, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.line },
  resultsBottom: { height: 8, backgroundColor: colors.card, borderWidth: 1, borderTopWidth: 0, borderColor: colors.line, borderBottomLeftRadius: 17, borderBottomRightRadius: 17 },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 11, paddingTop: 11, paddingBottom: 4 },
  resultsTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  resultsCount: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  resultsBody: { padding: 8 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 7, marginBottom: 9 },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: 9, overflow: 'hidden' },
  segmentButton: { minWidth: 56, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  segmentActive: { backgroundColor: colors.mint },
  segmentText: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  segmentTextActive: { color: colors.greenDark, fontWeight: '900' },
  modelHint: { fontSize: 10, color: colors.muted },
  notice: { color: colors.muted, fontSize: 10, lineHeight: 16, paddingHorizontal: 5, marginTop: 12 },
  emptyState: { alignItems: 'center', paddingVertical: 25, gap: 8 },
  noResults: { marginTop: 12 },
  emptyTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  emptyCopy: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginBottom: 4 },
});
