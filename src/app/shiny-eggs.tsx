import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ActionButton, Page, PageHeader, Panel } from '../components/ui';
import { HistoryIcon } from '../components/icons';
import { shinyEggImages } from '../data/shiny-egg-images';
import { useEggCollection } from '../hooks/useEggCollection';
import { collectionStats, EggFilter, eggSeasons, filterEggs, ShinyEgg, shinyEggs, sortEggsForDisplay, specialEggs } from '../shiny-eggs';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

const filters: { key: EggFilter; label: string }[] = [
  { key: 'all', label: '全部' }, { key: 'missing', label: '未收集' }, { key: 'collected', label: '已收集' },
];
const MAX_EGG_SLOT_WIDTH = 76;

export default function ShinyEggsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { counts, ready, busy, error, load, change } = useEggCollection();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<EggFilter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ShinyEgg | null>(null);
  const [gridWidth, setGridWidth] = useState(0);
  const columnCount = Math.max(5, Math.ceil(gridWidth / MAX_EGG_SLOT_WIDTH));
  const eggSlotWidth = `${100 / columnCount}%` as const;
  const summary = useMemo(() => collectionStats(shinyEggs, counts), [counts]);
  const sections = useMemo(() => {
    const groups: {
      key: string; badge: string; title: string;
      stats: ReturnType<typeof collectionStats>; visible: ShinyEgg[];
    }[] = [];
    // 特殊组（火红尾 / 云梦豚 / 共创精灵）放在最前面，不重复出现在赛季里。
    if (specialEggs.length) {
      groups.push({
        key: 'special', badge: '特', title: '特殊',
        stats: collectionStats(specialEggs, counts),
        visible: filterEggs(sortEggsForDisplay(specialEggs), counts, filter, query),
      });
    }
    for (const season of eggSeasons) {
      const eggs = sortEggsForDisplay(shinyEggs.filter((egg) => egg.season === season && !egg.special));
      groups.push({
        key: `s${season}`, badge: `S${season}`, title: `第 ${season} 赛季`,
        stats: collectionStats(eggs, counts),
        visible: filterEggs(eggs, counts, filter, query),
      });
    }
    return groups;
  }, [counts, filter, query]);
  const selectedCount = selected ? counts[selected.id] ?? 0 : 0;
  const close = () => { if (!busy) setSelected(null); };
  const save = async (delta: 1 | -1) => {
    if (selected && await change(selected.id, delta)) setSelected(null);
  };

  return (
    <Page>
      <PageHeader title="异色蛋收集" back />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        <Panel style={styles.summary}>
          <View style={styles.summaryHeading}>
            <Image source={shinyEggImages['3011'].color} style={styles.summaryEgg} resizeMode="contain" />
            <View style={styles.summaryText}><Text style={styles.title}>我的异色蛋图鉴</Text><Text style={styles.caption}>S1–S5 · 特殊 · 点击蛋图标，确认后收集 +1</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="查看异色蛋收集时间线" hitSlop={8} onPress={() => router.push('/shiny-egg-timeline')} style={({ pressed }) => [styles.timelineButton, pressed && styles.pressed]}>
              <HistoryIcon size={17} />
            </Pressable>
          </View>
          <View style={styles.stats}>
            {[
              { label: '已收集种类', value: `${summary.collected}/${summary.total}`, color: colors.primary },
              { label: '未收集种类', value: String(summary.missing), color: colors.ink },
              { label: '累计数量', value: String(summary.quantity), color: colors.ink },
            ].map((stat) => <View key={stat.label} style={styles.stat}><Text style={[styles.statNumber, { color: stat.color }]}>{ready ? stat.value : '—'}</Text><Text style={styles.statLabel}>{stat.label}</Text></View>)}
          </View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${ready ? summary.collected / summary.total * 100 : 0}%` }]} /></View>
        </Panel>

        <View style={styles.filters}>
          {filters.map((option) => <Pressable key={option.key} accessibilityRole="button" accessibilityState={{ selected: filter === option.key }} onPress={() => setFilter(option.key)} style={[styles.filter, filter === option.key && styles.filterActive]}><Text style={[styles.filterText, filter === option.key && styles.filterTextActive]}>{option.label}</Text></Pressable>)}
        </View>
        <TextInput accessibilityLabel="搜索异色蛋名称或形态" value={query} onChangeText={setQuery} placeholder="搜索精灵名称或形态" placeholderTextColor={colors.subtle} style={styles.search} clearButtonMode="while-editing" />

        {!ready ? <Panel style={styles.state}>{busy ? <><ActivityIndicator color={colors.primary} /><Text style={styles.note}>正在读取收集记录…</Text></> : <><Text style={styles.error}>{error}</Text><ActionButton title="重新读取" tone="soft" onPress={() => void load()} compact /></>}</Panel> : <>
          {error && !selected ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {sections.map((section) => <Panel key={section.key} style={styles.seasonPanel}>
            <View style={styles.seasonHeader}>
              <View style={styles.seasonBadge}><Text style={styles.seasonBadgeText}>{section.badge}</Text></View>
              <View style={styles.seasonText}><Text style={styles.seasonTitle}>{section.title}</Text><Text style={styles.seasonDetail}>已收集 {section.stats.collected}/{section.stats.total} 种 · 共 {section.stats.quantity} 枚</Text></View>
              <Text style={styles.missingPill}>还差 {section.stats.missing} 种</Text>
            </View>
            <View style={styles.eggGrid} onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}>
              {section.visible.map((egg) => {
                const count = counts[egg.id] ?? 0;
                return <View key={egg.id} style={[styles.eggSlot, { width: eggSlotWidth }]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${egg.name}${egg.form ? `，${egg.form}` : ''}，${count > 0 ? `已收集 ${count} 枚` : '未收集'}，点击记录数量`} disabled={busy} onPress={() => setSelected(egg)} style={({ pressed }) => [styles.eggCard, count > 0 && styles.eggCardCollected, pressed && styles.pressed]}>
                    <Image source={count > 0 ? shinyEggImages[egg.id].color : shinyEggImages[egg.id].gray} style={[styles.eggImage, count === 0 && styles.uncollectedImage]} resizeMode="contain" />
                    {count > 0 ? <View style={styles.quantityBadge}><Text adjustsFontSizeToFit numberOfLines={1} style={styles.quantityText}>x{count}</Text></View> : <Text style={styles.missingLabel}>未收集</Text>}
                  </Pressable>
                  <Text style={[styles.eggName, count === 0 && styles.uncollectedName]} numberOfLines={2}>{egg.name}</Text>
                  {egg.form ? <Text style={styles.form} numberOfLines={2}>{egg.form}</Text> : null}
                </View>;
              })}
            </View>
            {section.visible.length === 0 ? <Text style={styles.empty}>{query.trim() ? '没有匹配的异色蛋' : filter === 'missing' ? '已全部收集！' : '还没有收集记录'}</Text> : null}
          </Panel>)}
        </>}
      </ScrollView>

      <Modal visible={selected !== null} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <Pressable accessibilityLabel="关闭收集确认框" accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={close} disabled={busy} />
          <View accessibilityViewIsModal style={styles.dialog}>
            {selected ? <>
              <Image source={shinyEggImages[selected.id].color} style={styles.dialogImage} resizeMode="contain" />
              <Text style={styles.dialogTitle}>收集这枚异色蛋？</Text>
              <Text style={styles.dialogName}>{selected.name}{selected.form ? ` · ${selected.form}` : ''}</Text>
              <Text style={styles.dialogNote}>{selected.special ? '特殊' : `S${selected.season}`} · 当前 {selectedCount} 枚，确认后为 {selectedCount + 1} 枚</Text>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <View style={styles.dialogActions}>
                <View style={styles.dialogButton}><ActionButton title="取消" tone="quiet" onPress={close} disabled={busy} /></View>
                <View style={styles.dialogButton}><ActionButton title={busy ? '保存中…' : '确认收集 +1'} onPress={() => void save(1)} disabled={busy} /></View>
              </View>
              {selectedCount > 0 ? <Pressable accessibilityRole="button" accessibilityLabel={`减少一枚${selected.name}，更正为 ${selectedCount - 1} 枚`} disabled={busy} onPress={() => void save(-1)} style={styles.subtract}><Text style={styles.subtractText}>记多了？减去 1 枚</Text></Pressable> : null}
            </> : null}
          </View>
        </View>
      </Modal>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4, gap: 10 },
  summary: { padding: 14 },
  summaryHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  summaryEgg: { width: 46, height: 46 },
  summaryText: { flex: 1 },
  timelineButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.primaryPale, borderWidth: 1, borderColor: t.colors.line },
  title: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  caption: { color: t.colors.muted, fontSize: font.label, marginTop: 4, lineHeight: 17 },
  stats: { flexDirection: 'row', marginTop: 17, marginBottom: 13 },
  stat: { flex: 1, alignItems: 'center' },
  statNumber: { fontSize: font.hero, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { color: t.colors.muted, fontSize: font.caption, marginTop: 4 },
  progressTrack: { height: 6, backgroundColor: t.colors.primarySoft, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: t.colors.primary, borderRadius: 4 },
  note: { color: t.colors.muted, fontSize: font.caption, lineHeight: 16, marginTop: 9 },
  filters: { alignSelf: 'flex-end', width: '45%', maxWidth: 210, flexDirection: 'row', backgroundColor: t.colors.surfaceMuted, padding: 3, borderRadius: radius.sm, gap: 3 },
  filter: { flex: 1, minHeight: 30, alignItems: 'center', justifyContent: 'center', borderRadius: radius.xs },
  filterActive: { backgroundColor: t.colors.card },
  filterText: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  filterTextActive: { color: t.colors.primaryDark, fontWeight: '900' },
  search: { backgroundColor: t.colors.card, color: t.colors.ink, borderRadius: radius.sm, borderWidth: 1, borderColor: t.colors.line, paddingHorizontal: 13, paddingVertical: 11, fontSize: font.meta, minHeight: 44 },
  seasonPanel: { padding: 12 },
  seasonHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 13 },
  seasonBadge: { backgroundColor: t.colors.primarySoft, width: 37, height: 37, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  seasonBadgeText: { color: t.colors.primaryDark, fontSize: font.subtitle, fontWeight: '900' },
  seasonText: { flex: 1 },
  seasonTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  seasonDetail: { color: t.colors.muted, fontSize: font.caption, marginTop: 3 },
  missingPill: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '700', backgroundColor: t.colors.primarySoft, paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.xs, overflow: 'hidden' },
  eggGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  eggSlot: { maxWidth: MAX_EGG_SLOT_WIDTH, paddingHorizontal: 4, marginBottom: 10 },
  eggCard: { aspectRatio: 1, borderRadius: radius.sm, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center', padding: 3 },
  eggCardCollected: { backgroundColor: t.colors.primaryPale, borderColor: t.colors.primaryBorder },
  eggImage: { width: '84%', height: '84%', maxWidth: 56, maxHeight: 56 },
  uncollectedImage: { opacity: 0.58 },
  quantityBadge: { position: 'absolute', top: 3, right: 3, backgroundColor: t.colors.primary, borderRadius: 7, minWidth: 24, maxWidth: '90%', paddingHorizontal: 5, paddingVertical: 2 },
  quantityText: { color: t.colors.onPrimary, fontSize: font.caption, fontWeight: '900', textAlign: 'center' },
  missingLabel: { position: 'absolute', bottom: 4, color: t.colors.muted, backgroundColor: t.colors.surfaceMuted, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1, fontSize: font.caption, overflow: 'hidden' },
  eggName: { color: t.colors.ink, textAlign: 'center', fontSize: font.caption, fontWeight: '800', marginTop: 5, lineHeight: 14 },
  uncollectedName: { color: t.colors.muted },
  form: { color: t.colors.muted, fontSize: font.caption, lineHeight: 13, textAlign: 'center', marginTop: 1 },
  pressed: { opacity: 0.7 },
  empty: { color: t.colors.muted, fontSize: font.label, textAlign: 'center', paddingVertical: 20 },
  state: { alignItems: 'center', paddingVertical: 24, gap: 12 },
  error: { color: t.colors.red, fontSize: font.meta, lineHeight: 18, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: t.colors.backdrop, justifyContent: 'center', alignItems: 'center', padding: 22 },
  dialog: { width: '100%', maxWidth: 360, backgroundColor: t.colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: t.colors.lineSoft, padding: 22, alignItems: 'center', gap: 10, ...t.shadows.overlay },
  dialogImage: { width: 100, height: 100 },
  dialogTitle: { color: t.colors.ink, fontSize: font.display, fontWeight: '900' },
  dialogName: { color: t.colors.primaryDark, fontSize: font.body, fontWeight: '800', textAlign: 'center' },
  dialogNote: { color: t.colors.muted, fontSize: font.label, lineHeight: 17, textAlign: 'center' },
  dialogActions: { flexDirection: 'row', gap: 9, width: '100%', marginTop: 7 },
  dialogButton: { flex: 1 },
  subtract: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12 },
  subtractText: { color: t.colors.muted, fontSize: font.label },
});
