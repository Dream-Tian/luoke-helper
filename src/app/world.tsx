import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { ActionButton, AppTabBar, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { useWorldData } from '../context/AppContext';
import { WorldEntry, WorldSection } from '../rocom';
import { font, radius, Theme, useThemedStyles } from '../theme';
import { CachedImage } from '../components/CachedImage';
import { EntranceView, PressableScale, Skeleton, beginEntrance } from '../components/motion';

function WorldPortrait({ entry }: { entry: WorldEntry }) {
  const styles = useThemedStyles(makeStyles);
  const [failed, setFailed] = useState<string>();
  return (
    <View style={styles.portraitFrame}>
      {entry.image && failed !== entry.image ? <CachedImage source={{ uri: entry.image }} style={styles.portrait} onError={() => setFailed(entry.image)} /> : <Text style={styles.portraitFallback}>✦</Text>}
    </View>
  );
}

function WorldSkeletonList() {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.skeletonEntries}>
      {[0, 1, 2].map((key) => (
        <View key={key} style={styles.skeletonEntry}>
          <Skeleton width={45} height={45} borderRadius={11} />
          <View style={styles.skeletonEntryCopy}>
            <Skeleton width="45%" height={13} borderRadius={4} />
            <Skeleton width="72%" height={10} borderRadius={4} />
          </View>
        </View>
      ))}
    </View>
  );
}

function WorldGroup({ section }: { section: WorldSection }) {
  const styles = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const columns = width >= 500;
  return (
    <Panel>
      <SectionTitle title={section.title} detail={section.entries === undefined ? '未返回' : `${section.entries.length} 个`} />
      {section.facts?.length ? <View style={styles.sectionFacts}>{section.facts.map((fact) => <Text key={fact.label} style={styles.summaryFact}>{fact.label} · {fact.value}</Text>)}</View> : null}
      {section.entries?.length ? (
        <View style={[styles.entries, columns && styles.entryGrid]}>
          {section.entries.map((entry, index) => (
            <EntranceView key={`${entry.id}-${index}`} delay={Math.min(index, 10) * 40} style={columns ? styles.entryColumn : undefined}>
              <View style={styles.entry}>
                <View style={styles.entryHeading}>
                  <WorldPortrait entry={entry} />
                  <View style={styles.entryCopy}>
                    <Text style={styles.entryName}>{entry.name}</Text>
                    {entry.star ? <Text style={styles.star}>{entry.star <= 5 ? '★'.repeat(entry.star) : '★'}<Text style={styles.starLabel}> {entry.star} 星</Text></Text> : null}
                    {!entry.nameKnown ? <Text style={styles.muted}>名称暂未提供</Text> : null}
                  </View>
                  {entry.status ? <View style={[styles.status, entry.status === '已击败' && styles.statusDone]}><Text style={[styles.statusText, entry.status === '已击败' && styles.statusTextDone]}>{entry.status}</Text></View> : null}
                </View>
                {entry.facts.length ? <View style={styles.factList}>{entry.facts.map((fact, factIndex) => (
                  <View key={`${fact.label}-${factIndex}`} style={styles.factRow}>
                    <Text style={styles.factLabel}>{fact.label}</Text>
                    <Text style={styles.factValue}>{fact.value}</Text>
                  </View>
                ))}</View> : <Text style={styles.muted}>位置及更多详情暂未提供</Text>}
              </View>
            </EntranceView>
          ))}
        </View>
      ) : <Text style={styles.empty}>{section.entries === undefined ? '暂未取得这类信息，请稍后刷新。' : '当前没有这类世界信息。'}</Text>}
      {section.notice ? <Text style={styles.notice}>{section.notice}</Text> : null}
    </Panel>
  );
}

export default function WorldScreen() {
  const styles = useThemedStyles(makeStyles);
  const { ready, uid, world, worldBusy, worldError, refreshWorld } = useWorldData();
  const [selected, setSelected] = useState<WorldSection['kind']>('flowers');
  const prevHadWorld = useRef(false);
  const selectedSection = world?.sections.find((section) => section.kind === selected);
  useEffect(() => {
    if (ready && uid) void refreshWorld();
  }, [ready, uid, refreshWorld]);

  useEffect(() => {
    // 世界信息从无到有时打开进场动画窗口；手动刷新保留内容不重播。
    if (world && !prevHadWorld.current) beginEntrance();
    prevHadWorld.current = Boolean(world);
  }, [world]);

  return (
    <Page>
      <PageHeader title="世界信息" back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Panel>
          <View style={styles.heading}>
            <View style={styles.copy}>
              <Text style={styles.title}>我的世界</Text>
              <Text style={styles.muted}>{uid ? `UID ${uid} · 使用“我的”页面绑定的账号` : '先在“我的”页面绑定游戏 UID'}</Text>
            </View>
            {uid ? <ActionButton title={worldBusy ? '查询中…' : '刷新'} onPress={() => void refreshWorld(true)} disabled={worldBusy || !ready} compact tone="soft" /> : null}
          </View>
          {worldError ? <Text style={styles.error}>{world ? '刷新失败，仍显示上次结果。' : ''}{worldError}</Text> : null}
        </Panel>
        {!uid ? (
          <Panel><Text style={styles.empty}>绑定 UID 后，可以查询花种 NPC、世界首领和传说 BOSS。</Text><ActionButton title="去绑定 UID" onPress={() => router.push('/(tabs)/mine')} /></Panel>
        ) : world ? (
          <>
            <View style={styles.categoryRow}>
              {world.sections.map((section) => <PressableScale key={section.kind} outerStyle={styles.categoryOuter} accessibilityRole="button" accessibilityState={{ selected: selected === section.kind }} onPress={() => setSelected(section.kind)} style={[styles.category, selected === section.kind && styles.categorySelected]}>
                <Text style={[styles.categoryTitle, selected === section.kind && styles.categoryTitleSelected]}>{section.title}</Text>
              </PressableScale>)}
            </View>
            {selectedSection ? <WorldGroup section={selectedSection} /> : null}
          </>
        ) : worldBusy ? (
          <Panel><WorldSkeletonList /></Panel>
        ) : (
          <Panel><Text style={styles.empty}>查询当前账号的花种 NPC、世界首领和传说 BOSS。</Text><ActionButton title={worldError ? '重试' : '查询世界信息'} onPress={() => void refreshWorld(true)} disabled={!ready} /></Panel>
        )}
      </ScrollView>
      <AppTabBar />
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12, gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  copy: { flex: 1, gap: 5 },
  title: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  muted: { color: t.colors.muted, fontSize: font.label, lineHeight: 17 },
  error: { color: t.colors.red, fontSize: font.label, lineHeight: 18, marginTop: 10 },
  empty: { color: t.colors.muted, fontSize: font.meta, lineHeight: 20, paddingVertical: 15 },
  categoryRow: { flexDirection: 'row', gap: 8 },
  categoryOuter: { flex: 1 },
  category: { alignItems: 'center', borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 4, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.cardGlassBorder, gap: 4 },
  categorySelected: { backgroundColor: t.colors.primarySoft, borderColor: t.colors.primaryBorder },
  categoryTitle: { color: t.colors.ink, fontSize: font.meta, fontWeight: '800' },
  categoryTitleSelected: { color: t.colors.primaryDark },
  sectionFacts: { backgroundColor: t.colors.cream, borderWidth: 1, borderColor: t.colors.goldBorder, borderRadius: radius.sm, padding: 10, marginTop: 12, gap: 5 },
  summaryFact: { color: t.colors.goldDark, fontSize: font.meta, lineHeight: 18, fontWeight: '700' },
  skeletonEntries: { gap: 9, marginTop: 2 },
  skeletonEntry: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: radius.md, padding: 11 },
  skeletonEntryCopy: { flex: 1, gap: 6 },
  entries: { gap: 9, marginTop: 12 },
  entryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start' },
  entryColumn: { width: '49%' },
  entryHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  entryCopy: { flex: 1, gap: 3 },
  portraitFrame: { width: 45, height: 45, borderRadius: 11, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center' },
  portrait: { width: 40, height: 40 },
  portraitFallback: { color: t.colors.primary, fontSize: 24 },
  star: { color: t.colors.gold, fontSize: font.label, letterSpacing: 1 },
  starLabel: { color: t.colors.muted, fontSize: font.caption, letterSpacing: 0 },
  status: { backgroundColor: t.colors.cream, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
  statusDone: { backgroundColor: t.colors.mint },
  statusText: { color: t.colors.goldDark, fontSize: font.caption, fontWeight: '700' },
  statusTextDone: { color: t.colors.greenDark },
  factList: { gap: 5, marginTop: 5 },
  entry: { backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.cardGlassBorder, borderRadius: radius.md, padding: 11, gap: 6 },
  entryName: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '800', marginBottom: 2 },
  factRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  factLabel: { color: t.colors.muted, fontSize: font.label, lineHeight: 17, width: 60 },
  factValue: { flex: 1, color: t.colors.ink, fontSize: font.meta, lineHeight: 17 },
  notice: { color: t.colors.goldDark, fontSize: font.label, lineHeight: 17, marginTop: 10 },
});
