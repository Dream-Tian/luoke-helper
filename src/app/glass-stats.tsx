import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Page, PageHeader, Panel } from '../components/ui';
import { useAccount, useGlassData } from '../context/AppContext';
import { glassDescription, summarizeGlass } from '../glass';
import { colors } from '../theme';
import { CachedImage } from '../components/CachedImage';

export default function GlassStatsScreen() {
  const { loggedIn, loginProvider } = useAccount();
  const { inventory, glassBusy, glassError, glassProgress, zoneLabel, refreshGlass } = useGlassData();
  const [tab, setTab] = useState<'pets' | 'catalog'>('pets');
  useEffect(() => { if (loggedIn && loginProvider) void refreshGlass(); }, [loggedIn, loginProvider, refreshGlass]);
  const summary = useMemo(() => inventory ? summarizeGlass(inventory.pets) : null, [inventory]);
  const totals = inventory?.totals ?? {};
  const facts = summary ? [
    { label: '炫彩精灵', value: totals.dazzling ?? summary.quantity },
    { label: '涉及种类', value: summary.speciesCount },
    { label: '重复个数', value: summary.duplicateQuantity },
    { label: '炫彩平均等级', value: totals.averageLevel ?? '—' },
    { label: '账号异色', value: totals.shiny ?? '—' },
    { label: '了不起', value: totals.great ?? '—' },
  ] : [];

  if (!loggedIn) return <Page><PageHeader title="炫彩统计" back /><Panel style={styles.state}><Text style={styles.stateTitle}>登录后查看炫彩背包</Text><Text style={styles.stateText}>请在“我的”页面右上角完成 QQ 或微信扫码登录。</Text></Panel></Page>;
  return <Page>
    <PageHeader title="炫彩统计" back />
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Panel style={styles.hero}>
        <View style={styles.heroTop}><View><Text style={styles.title}>炫彩精灵统计</Text><Text style={styles.subtitle}>按账号炫彩背包统计种类、重复与变异构成，配色目录来自当前客户端配置</Text></View><Text style={styles.version}>1.111.0</Text></View>
        <View style={styles.heroActions}>
          <View style={styles.accountPill}><Text style={styles.accountPillText} numberOfLines={1}>当前登录账号：{zoneLabel}</Text></View>
          <Pressable accessibilityRole="button" onPress={() => void refreshGlass(true)} disabled={glassBusy} style={styles.refresh}><Text style={styles.refreshText}>{glassBusy ? '读取中…' : '刷新炫彩背包'}</Text></Pressable>
        </View>
        {glassBusy ? <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text style={styles.stateText}>{glassProgress || '正在读取炫彩背包…'}</Text></View> : null}
        {glassError ? <Text accessibilityRole="alert" style={styles.error}>{glassError}</Text> : null}
      </Panel>
      {summary ? <>
        <Panel><View style={styles.factGrid}>{facts.map((fact) => <View key={fact.label} style={styles.factCell}><Text style={styles.factValue}>{fact.value}</Text><Text style={styles.factLabel}>{fact.label}</Text></View>)}</View></Panel>
        <View style={styles.tabs}>{[['pets', '我的精灵'], ['catalog', '配色目录']] .map(([key, label]) => <Pressable key={key} onPress={() => setTab(key as 'pets' | 'catalog')} style={[styles.tab, tab === key && styles.tabActive]}><Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text></Pressable>)}</View>
        {tab === 'pets' ? <>
          <Panel><Text style={styles.sectionTitle}>账号炫彩精灵</Text><Text style={styles.sectionHint}>共 {summary.speciesCount} 种 · {summary.duplicateSpecies} 种存在重复</Text>
            {summary.species.map((species) => <View key={species.id} style={styles.petRow}><CachedImage source={{ uri: species.image }} style={styles.petImage} contentFit="cover" /><View style={styles.petInfo}><Text style={styles.petName}>{species.name}</Text><Text style={styles.petDetail}>{species.pets.map((pet) => `${glassDescription(pet)}${pet.quantity > 1 ? ` ×${pet.quantity}` : ''}`).join('；')}</Text></View><Text style={styles.petCount}>×{species.quantity}</Text></View>)}
          </Panel>
          <Panel><Text style={styles.sectionTitle}>分布统计</Text>
            <Distribution title="变异构成" rows={summary.variants} />
            <Distribution title="属性系别" rows={summary.types} />
            <Distribution title="等级分布" rows={summary.levels} />
            <Distribution title="天赋等级" rows={summary.talents} />
          </Panel>
          <Panel><Text style={styles.sectionTitle}>关于配色与粒子</Text><Text style={styles.sectionHint}>上游炫彩背包接口只返回每一只的变异类型（炫彩 / 异色炫彩），不返回配色与粒子；家园中展示的精灵才带有精确配色信息，因此本页不做配色与粒子分布统计。</Text></Panel>
        </> : <Panel><Text style={styles.sectionTitle}>当前客户端炫彩目录</Text><Text style={styles.sectionHint}>39 种配色 · 4 种粒子 · 5 款隐藏炫彩，来自本机客户端配置表；仅作对照，账号背包不返回逐只配色，故不显示持有数量。</Text><Text style={styles.catalogTitle}>普通配色</Text>{summary.colors.map((entry) => <View key={entry.id} style={styles.catalogRow}><View style={[styles.swatch, { backgroundColor: entry.color1 }]} /><View style={[styles.swatch, { backgroundColor: entry.color2 }]} /><Text style={styles.catalogName}>{entry.name}</Text><Text style={styles.catalogCount}>{entry.id}</Text></View>)}<Text style={styles.catalogTitle}>粒子</Text>{summary.particles.map((entry) => <View key={entry.id} style={styles.catalogRow}><Text style={styles.particleDot}>✦</Text><Text style={styles.catalogName}>{entry.name}</Text><Text style={styles.catalogCount}>{entry.id}</Text></View>)}<Text style={styles.catalogTitle}>隐藏炫彩</Text>{summary.hidden.map((entry) => <View key={entry.id} style={styles.catalogRow}><View style={[styles.hiddenDot, { backgroundColor: entry.nameColor }]} /><Text style={styles.catalogName}>{entry.name}{entry.resident ? ' · 常驻' : entry.season ? ` · S${entry.season}` : ''}</Text><Text style={styles.catalogCount}>{entry.id}</Text></View>)}</Panel>}
      </> : !glassBusy ? <Panel style={styles.state}><Text style={styles.stateTitle}>暂无炫彩数据</Text><Text style={styles.stateText}>刷新后会读取当前账号的炫彩精灵背包。</Text></Panel> : null}
    </ScrollView>
  </Page>;
}

function Distribution({ title, rows }: { title: string; rows: { name: string; quantity: number; color?: string }[] }) {
  if (!rows.length) return <View style={styles.distribution}><Text style={styles.catalogTitle}>{title}</Text><Text style={styles.sectionHint}>账号中暂无记录</Text></View>;
  const max = Math.max(...rows.map((row) => row.quantity));
  return <View style={styles.distribution}><Text style={styles.catalogTitle}>{title}</Text>{rows.map((row) => <View key={row.name} style={styles.barRow}><Text style={styles.barName}>{row.name}</Text><View style={styles.barTrack}><View style={[styles.bar, { width: `${row.quantity / max * 100}%`, backgroundColor: row.color || colors.primary }]} /></View><Text style={styles.barValue}>{row.quantity}</Text></View>)}</View>;
}

const styles = StyleSheet.create({ content: { padding: 11, gap: 10, paddingBottom: 24 }, hero: { padding: 14 }, heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }, title: { color: colors.ink, fontSize: 18, fontWeight: '900' }, subtitle: { color: colors.muted, fontSize: 10, lineHeight: 16, marginTop: 4, maxWidth: 250 }, version: { color: colors.goldDark, fontSize: 10, fontWeight: '800', backgroundColor: colors.cream, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8 }, accountPill: { flexShrink: 1, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: colors.primarySoft }, accountPillText: { color: colors.primaryDark, fontSize: 11, fontWeight: '800' }, heroActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 13 }, loading: { alignItems: 'center', gap: 6, paddingVertical: 13 }, factGrid: { flexDirection: 'row', flexWrap: 'wrap' }, factCell: { width: '33.33%', paddingVertical: 9, alignItems: 'center' }, factValue: { color: colors.ink, fontSize: 17, fontWeight: '900' }, factLabel: { color: colors.muted, fontSize: 10, marginTop: 3 }, state: { margin: 11, alignItems: 'center', padding: 30 }, stateTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', textAlign: 'center' }, stateText: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 7 }, refresh: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.primaryPale }, refreshText: { color: colors.primaryDark, fontSize: 11, fontWeight: '800' }, error: { color: colors.red, fontSize: 11, lineHeight: 16, marginTop: 10 }, tabs: { flexDirection: 'row', gap: 7, justifyContent: 'flex-end' }, tab: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.surfaceMuted }, tabActive: { backgroundColor: colors.primary }, tabText: { color: colors.muted, fontSize: 11, fontWeight: '800' }, tabTextActive: { color: '#fff' }, sectionTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' }, sectionHint: { color: colors.muted, fontSize: 10, lineHeight: 16, marginTop: 4 }, petRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.lineSoft }, petImage: { width: 42, height: 42, borderRadius: 11, backgroundColor: colors.surface }, petInfo: { flex: 1, gap: 3 }, petName: { color: colors.ink, fontSize: 13, fontWeight: '800' }, petDetail: { color: colors.muted, fontSize: 10, lineHeight: 15 }, petCount: { color: colors.primaryDark, fontSize: 12, fontWeight: '900' }, distribution: { marginTop: 12 }, catalogTitle: { color: colors.primaryDark, fontSize: 11, fontWeight: '900', marginTop: 13, marginBottom: 3 }, barRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 4 }, barName: { width: 78, color: colors.ink, fontSize: 10 }, barTrack: { flex: 1, height: 9, borderRadius: 5, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }, bar: { height: 9, borderRadius: 5 }, barValue: { width: 30, textAlign: 'right', color: colors.muted, fontSize: 10, fontWeight: '800' }, catalogRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.lineSoft }, swatch: { width: 15, height: 15, borderRadius: 5 }, catalogName: { flex: 1, color: colors.ink, fontSize: 11 }, catalogCount: { color: colors.muted, fontSize: 10, fontWeight: '800' }, particleDot: { width: 15, color: colors.primary, fontSize: 13, textAlign: 'center' }, hiddenDot: { width: 15, height: 15, borderRadius: 8 } });
