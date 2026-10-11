import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Page, PageHeader, Panel } from '../components/ui';
import { useAccount, useGlassData } from '../context/AppContext';
import { glassDescription, summarizeGlass } from '../glass';
import { colors } from '../theme';

export default function GlassStatsScreen() {
  const { loggedIn } = useAccount();
  const { inventory, glassBusy, glassError, glassProgress, refreshGlass } = useGlassData();
  const [zone, setZone] = useState<0 | 1>(0);
  const [tab, setTab] = useState<'pets' | 'catalog'>('pets');
  useEffect(() => { if (loggedIn) void refreshGlass(zone); }, [loggedIn, refreshGlass, zone]);
  const summary = useMemo(() => inventory ? summarizeGlass(inventory.pets) : null, [inventory]);
  const colorsWithPets = summary?.colors.filter((entry) => entry.quantity > 0) ?? [];
  const particlesWithPets = summary?.particles.filter((entry) => entry.quantity > 0) ?? [];
  const hiddenWithPets = summary?.hidden.filter((entry) => entry.quantity > 0) ?? [];

  if (!loggedIn) return <Page><PageHeader title="炫彩统计" back /><Panel style={styles.state}><Text style={styles.stateTitle}>登录后查看炫彩背包</Text><Text style={styles.stateText}>请在“我的”页面右上角完成 QQ 或微信扫码登录。</Text></Panel></Page>;
  return <Page>
    <PageHeader title="炫彩统计" back />
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Panel style={styles.hero}>
        <View style={styles.heroTop}><View><Text style={styles.title}>炫彩精灵统计</Text><Text style={styles.subtitle}>读取账号炫彩背包，配色与粒子按当前客户端配置解析</Text></View><Text style={styles.version}>1.111.0</Text></View>
        <View style={styles.zones}>{([{ key: 0, label: 'QQ 区' }, { key: 1, label: '微信区' }] as const).map((option) => <Pressable key={option.key} onPress={() => setZone(option.key)} style={[styles.zone, zone === option.key && styles.zoneActive]}><Text style={[styles.zoneText, zone === option.key && styles.zoneTextActive]}>{option.label}</Text></Pressable>)}</View>
        {glassBusy ? <View style={styles.loading}><ActivityIndicator color={colors.purple} /><Text style={styles.stateText}>{glassProgress || '正在读取炫彩背包…'}</Text></View> : null}
        {glassError ? <Text accessibilityRole="alert" style={styles.error}>{glassError}</Text> : null}
        <Pressable accessibilityRole="button" onPress={() => void refreshGlass(zone, true)} disabled={glassBusy} style={styles.refresh}><Text style={styles.refreshText}>{glassBusy ? '读取中…' : '刷新炫彩背包'}</Text></Pressable>
      </Panel>
      {summary ? <>
        <View style={styles.metrics}>{[
          ['炫彩总数', summary.quantity], ['精灵种类', summary.species.length], ['重复精灵', summary.duplicateQuantity], ['未知外观', summary.unknown],
        ].map(([label, value]) => <Panel key={String(label)} style={styles.metric}><Text style={styles.metricValue}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></Panel>)}</View>
        <View style={styles.tabs}>{[['pets', '我的精灵'], ['catalog', '配色目录']] .map(([key, label]) => <Pressable key={key} onPress={() => setTab(key as 'pets' | 'catalog')} style={[styles.tab, tab === key && styles.tabActive]}><Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text></Pressable>)}</View>
        {tab === 'pets' ? <>
          <Panel><Text style={styles.sectionTitle}>账号炫彩精灵</Text><Text style={styles.sectionHint}>共 {summary.species.length} 种 · {summary.duplicateSpecies} 种存在重复</Text>
            {summary.species.map((species) => <View key={species.id} style={styles.petRow}><Image source={{ uri: species.image }} style={styles.petImage} /><View style={styles.petInfo}><Text style={styles.petName}>{species.name}</Text><Text style={styles.petDetail}>{species.pets.map((pet) => `${glassDescription(pet.appearance)}${pet.quantity > 1 ? ` ×${pet.quantity}` : ''}`).join('；')}</Text></View><Text style={styles.petCount}>×{species.quantity}</Text></View>)}
          </Panel>
          <Panel><Text style={styles.sectionTitle}>分布统计</Text><Distribution title="普通配色" rows={colorsWithPets.map((entry) => ({ name: entry.name, value: entry.quantity, color: entry.color2 }))} /><Distribution title="粒子" rows={particlesWithPets.map((entry) => ({ name: entry.name, value: entry.quantity }))} /><Distribution title="隐藏炫彩" rows={hiddenWithPets.map((entry) => ({ name: entry.name, value: entry.quantity }))} /></Panel>
        </> : <Panel><Text style={styles.sectionTitle}>当前客户端炫彩目录</Text><Text style={styles.sectionHint}>39 种配色 · 4 种粒子 · 5 款隐藏炫彩；账号背包只会标记已拥有项目。</Text><Text style={styles.catalogTitle}>普通配色</Text>{summary.colors.map((entry) => <View key={entry.id} style={styles.catalogRow}><View style={[styles.swatch, { backgroundColor: entry.color1 }]} /><View style={[styles.swatch, { backgroundColor: entry.color2 }]} /><Text style={styles.catalogName}>{entry.name}</Text><Text style={styles.catalogCount}>{entry.quantity ? `×${entry.quantity}` : '—'}</Text></View>)}<Text style={styles.catalogTitle}>粒子</Text>{summary.particles.map((entry) => <View key={entry.id} style={styles.catalogRow}><Text style={styles.particleDot}>✦</Text><Text style={styles.catalogName}>{entry.name}</Text><Text style={styles.catalogCount}>{entry.quantity ? `×${entry.quantity}` : '—'}</Text></View>)}<Text style={styles.catalogTitle}>隐藏炫彩</Text>{summary.hidden.map((entry) => <View key={entry.id} style={styles.catalogRow}><View style={[styles.hiddenDot, { backgroundColor: entry.nameColor }]} /><Text style={styles.catalogName}>{entry.name}{entry.resident ? ' · 常驻' : entry.season ? ` · S${entry.season}` : ''}</Text><Text style={styles.catalogCount}>{entry.quantity ? `×${entry.quantity}` : '—'}</Text></View>)}</Panel>}
      </> : !glassBusy ? <Panel style={styles.state}><Text style={styles.stateTitle}>暂无炫彩数据</Text><Text style={styles.stateText}>刷新后会读取当前账号的炫彩精灵背包。</Text></Panel> : null}
    </ScrollView>
  </Page>;
}

function Distribution({ title, rows }: { title: string; rows: { name: string; value: number; color?: string }[] }) {
  if (!rows.length) return <View style={styles.distribution}><Text style={styles.catalogTitle}>{title}</Text><Text style={styles.sectionHint}>账号中暂无已确认记录</Text></View>;
  const max = Math.max(...rows.map((row) => row.value));
  return <View style={styles.distribution}><Text style={styles.catalogTitle}>{title}</Text>{rows.map((row) => <View key={row.name} style={styles.barRow}><Text style={styles.barName}>{row.name}</Text><View style={styles.barTrack}><View style={[styles.bar, { width: `${row.value / max * 100}%`, backgroundColor: row.color || colors.purple }]} /></View><Text style={styles.barValue}>{row.value}</Text></View>)}</View>;
}

const styles = StyleSheet.create({ content: { padding: 11, gap: 10, paddingBottom: 24 }, hero: { padding: 14 }, heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }, title: { color: colors.ink, fontSize: 18, fontWeight: '900' }, subtitle: { color: colors.muted, fontSize: 10, lineHeight: 16, marginTop: 4, maxWidth: 250 }, version: { color: '#a58135', fontSize: 10, fontWeight: '800', backgroundColor: '#fff7e2', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8 }, zones: { flexDirection: 'row', gap: 7, marginTop: 13 }, zone: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: '#f5f3f9' }, zoneActive: { backgroundColor: '#eee7ff' }, zoneText: { color: colors.muted, fontSize: 11, fontWeight: '800' }, zoneTextActive: { color: colors.purpleDark }, loading: { alignItems: 'center', gap: 6, paddingVertical: 13 }, state: { margin: 11, alignItems: 'center', padding: 30 }, stateTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', textAlign: 'center' }, stateText: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 7 }, refresh: { alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.lavenderBlue }, refreshText: { color: '#4773d9', fontSize: 11, fontWeight: '800' }, error: { color: colors.red, fontSize: 11, lineHeight: 16, marginTop: 10 }, metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, metric: { flexBasis: '48%', flexGrow: 1, alignItems: 'center', paddingVertical: 12 }, metricValue: { color: colors.purpleDark, fontSize: 20, fontWeight: '900' }, metricLabel: { color: colors.muted, fontSize: 10, marginTop: 3 }, tabs: { flexDirection: 'row', gap: 7 }, tab: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f5f3f9' }, tabActive: { backgroundColor: colors.purple }, tabText: { color: colors.muted, fontSize: 11, fontWeight: '800' }, tabTextActive: { color: '#fff' }, sectionTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' }, sectionHint: { color: colors.muted, fontSize: 10, lineHeight: 16, marginTop: 4 }, petRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#f1eff5' }, petImage: { width: 42, height: 42, borderRadius: 11, backgroundColor: '#faf9fd' }, petInfo: { flex: 1 }, petName: { color: colors.ink, fontSize: 12, fontWeight: '800' }, petDetail: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 }, petCount: { color: colors.purpleDark, fontSize: 13, fontWeight: '900' }, distribution: { marginTop: 13 }, catalogTitle: { color: colors.ink, fontSize: 12, fontWeight: '900', marginTop: 13, marginBottom: 7 }, barRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 }, barName: { width: 98, color: colors.muted, fontSize: 10 }, barTrack: { flex: 1, height: 7, backgroundColor: '#f0edf7', borderRadius: 6, overflow: 'hidden' }, bar: { height: '100%', borderRadius: 6 }, barValue: { width: 20, color: colors.ink, fontSize: 10, fontWeight: '800', textAlign: 'right' }, catalogRow: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 30, borderBottomWidth: 1, borderBottomColor: '#f3f1f6' }, swatch: { width: 14, height: 14, borderRadius: 5 }, hiddenDot: { width: 14, height: 14, borderRadius: 7 }, particleDot: { width: 14, color: '#ba852e', fontSize: 14, textAlign: 'center' }, catalogName: { flex: 1, color: colors.ink, fontSize: 11 }, catalogCount: { color: colors.muted, fontSize: 10 },
});
