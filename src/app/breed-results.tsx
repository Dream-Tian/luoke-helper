import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { AppTabBar, Page, PageHeader, Panel } from '../components/ui';
import { BreedQueryPanel } from '../components/BreedQueryPanel';
import { EggBreedCard, EggBreedRow } from '../components/EggBreedViews';
import { useEggBreedResults } from '../context/AppContext';
import { colors } from '../theme';

export default function BreedResultsScreen() {
  const { breedResult, breedBusy } = useEggBreedResults();
  const [viewMode, setViewMode] = useState<'卡片' | '列表'>('卡片');
  const [shinyOnly, setShinyOnly] = useState(false);
  const [gridWidth, setGridWidth] = useState(330);
  const columns = Math.max(3, Math.min(5, Math.floor((gridWidth + 7) / 105)));
  const cardWidth = Math.floor((gridWidth - (columns - 1) * 7) / columns);
  const matches = breedResult?.matches.filter((item) => !shinyOnly || item.hasShiningProbability) || [];

  return (
    <Page>
      <PageHeader title="可繁殖精灵" back />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <BreedQueryPanel initialName={breedResult?.query} initialGender={breedResult?.gender} />
          {breedResult ? (
            <>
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
                  <Switch value={shinyOnly} onValueChange={setShinyOnly} trackColor={{ false: colors.line, true: '#c9b0ff' }} thumbColor={shinyOnly ? colors.purple : '#fff'} accessibilityLabel="筛选出有异色的精灵" />
                </View>
              </Panel>
              <View style={styles.resultsPanel}>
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
                  {matches.length ? (
                    viewMode === '卡片'
                      ? <View style={styles.grid} onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}>{matches.map((item) => <EggBreedCard key={`${item.id}-${item.formLabel || ''}`} item={item} width={cardWidth} />)}</View>
                      : <View>{matches.map((item) => <EggBreedRow key={`${item.id}-${item.formLabel || ''}`} item={item} />)}</View>
                  ) : (
                    <View style={styles.emptyState}><Text style={styles.emptyIcon}>🥚</Text><Text style={styles.emptyTitle}>没有找到共享蛋组的精灵</Text></View>
                  )}
                </View>
              </View>
              <Text style={styles.notice}>{breedResult.notice}</Text>
            </>
          ) : (
            <Panel style={styles.emptyState}>
              <Text style={styles.emptyIcon}>{breedBusy ? '…' : '🥚'}</Text>
              <Text style={styles.emptyTitle}>{breedBusy ? '正在查询' : '还没有查询结果'}</Text>
              <Text style={styles.emptyCopy}>{breedBusy ? '查询完成后将在这里显示结果。' : '在上方输入精灵名称即可查询。'}</Text>
            </Panel>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <AppTabBar />
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { backgroundColor: colors.page },
  scrollContent: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 18, gap: 12 },
  summary: { padding: 14, borderRadius: 17 },
  summaryTitle: { color: colors.ink, fontSize: 18, fontWeight: '900' },
  summarySubtitle: { color: colors.green, fontSize: 12, fontWeight: '800', marginTop: 6 },
  summaryGroups: { color: colors.muted, fontSize: 11, marginTop: 4 },
  summaryCount: { color: colors.muted, fontSize: 10, marginTop: 5 },
  shinyFilter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 7, marginTop: 8 },
  shinyFilterCopy: { flex: 1 },
  shinyFilterTitle: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  shinyFilterHint: { color: colors.muted, fontSize: 9, marginTop: 2 },
  resultsPanel: { borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 11, paddingTop: 11, paddingBottom: 4 },
  resultsTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  resultsCount: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  resultsBody: { padding: 8 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 7, marginBottom: 9 },
  segment: { flexDirection: 'row', backgroundColor: colors.page, borderRadius: 9, overflow: 'hidden' },
  segmentButton: { minWidth: 56, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  segmentActive: { backgroundColor: colors.mint },
  segmentText: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  segmentTextActive: { color: '#25734a', fontWeight: '900' },
  modelHint: { fontSize: 10, color: colors.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 7, rowGap: 8 },
  notice: { color: colors.muted, fontSize: 10, lineHeight: 16, paddingHorizontal: 5 },
  emptyState: { alignItems: 'center', paddingVertical: 25, gap: 8 },
  emptyIcon: { fontSize: 34 },
  emptyTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  emptyCopy: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginBottom: 4 },
});
