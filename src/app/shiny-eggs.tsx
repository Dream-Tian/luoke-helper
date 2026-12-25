import { accountScreen, type AccountProps } from '../components/AccountScreen';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ActionButton, Page, Panel } from '../components/ui';
import { CollectionHeader, CollectionScroll, CollectionSearch, CollectionTabs } from '../components/CollectionHeader';
import { HistoryIcon, RefreshIcon } from '../components/icons';
import { shinyEggImages } from '../data/shiny-egg-images';
import { useEggCollection } from '../hooks/useEggCollection';
import { collectionStats, EggFilter, eggSeasons, filterEggs, ShinyEgg, shinyEggs, sortEggsForDisplay, specialEggs } from '../shiny-eggs';
import { collectionColors as palette, font, radius, Theme, useTheme, useThemedStyles } from '../theme';

const filters: { key: EggFilter; label: string }[] = [
  { key: 'all', label: '全部' }, { key: 'missing', label: '未收集' }, { key: 'collected', label: '已收集' },
];

export default accountScreen(ShinyEggsScreen);

function ShinyEggsScreen({ uid, scope }: AccountProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors, dark } = useTheme();
  const accent = dark ? palette.eggLight : palette.eggAccent;
  const [seasonKey, setSeasonKey] = useState('all');
  const { counts, ready, busy, error, load, change } = useEggCollection(scope);
  const [filter, setFilter] = useState<EggFilter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ShinyEgg | null>(null);
  const summary = useMemo(() => collectionStats(shinyEggs, counts), [counts]);
  const sections = useMemo(() => {
    const groups: {
      key: string; badge: string; title: string;
      stats: ReturnType<typeof collectionStats>; visible: ShinyEgg[];
    }[] = [];
    // 特殊组（火红尾 / 云梦豚 / 共创精灵）放在最前面，不重复出现在赛季里。
    if (specialEggs.length) {
      groups.push({
        key: 'special', badge: '特殊', title: '特殊',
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
  const visibleSections = sections.filter(section =>
    seasonKey === 'all' ? section.visible.length > 0 : section.key === seasonKey);
  const emptyLabel = query.trim() ? '没有匹配的异色蛋' : filter === 'missing' ? '已全部收集！' : '还没有收集记录';
  const selectedCount = selected ? counts[selected.id] ?? 0 : 0;
  const close = () => { if (!busy) setSelected(null); };
  const save = async (delta: 1 | -1) => {
    if (selected && await change(selected.id, delta)) setSelected(null);
  };

  return (
    <Page>
      <CollectionScroll contentContainerStyle={styles.content} accent={palette.jade}>
        <CollectionHeader uid={uid} eggs actions={<>
            <Pressable accessibilityRole="button" accessibilityLabel="查看异色蛋收集时间线" hitSlop={8} onPress={() => router.push('/shiny-egg-timeline')} style={({ pressed }) => [styles.timelineButton, pressed && styles.pressed]}>
              <HistoryIcon size={17} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="更新异色蛋收集" hitSlop={8} onPress={() => router.push('/shiny-egg-snapshot')} style={({ pressed }) => [styles.timelineButton, pressed && styles.pressed]}>
              <RefreshIcon size={17} />
            </Pressable>
        </>}>
          <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>{ready ? summary.collected : '—'} <Text style={styles.limit}>/ {summary.total}</Text></Text>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${ready && summary.total ? summary.collected / summary.total * 100 : 0}%` }]} /></View>
          <Text style={styles.limit} numberOfLines={1} adjustsFontSizeToFit>{ready ? `还差 ${summary.missing} 种 · 累计 ${summary.quantity} 枚` : '读取中…'}</Text>
        </CollectionHeader>
        <CollectionSearch value={query} onChange={(text) => { setQuery(text); setSeasonKey('all'); }} placeholder="搜索精灵名称或形态" />
        <CollectionTabs options={filters} value={filter} onChange={setFilter} accent={accent} />

        {!ready ? <Panel style={styles.state}>{busy ? <><ActivityIndicator color={colors.primary} /><Text style={styles.note}>正在读取收集记录…</Text></> : <><Text style={styles.error}>{error}</Text><ActionButton title="重新读取" tone="soft" onPress={() => void load()} compact /></>}</Panel> : <>
          {error && !selected ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <ScrollView style={styles.seasonBar} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.seasons}>
            {[{ key: 'all', badge: '全部' }, ...sections].map(({ key, badge }) => (
              <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: seasonKey === key }}
                onPress={() => setSeasonKey(key)} style={[styles.season, seasonKey === key && styles.active]}>
                <Text style={{ color: seasonKey === key ? palette.white : colors.ink, fontWeight: '700' }}>{badge}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {visibleSections.map((section) => <View key={section.key}>
            <View style={styles.seasonHeader}>
              <View style={styles.seasonText}><Text style={styles.seasonTitle}>{section.title}</Text><Text style={styles.seasonDetail}>已收集 {section.stats.collected}/{section.stats.total} 种 · 共 {section.stats.quantity} 枚</Text></View>
              <Text style={styles.missingPill}>还差 {section.stats.missing} 种</Text>
            </View>
            <View style={styles.eggGrid}>
              {section.visible.map((egg) => {
                const count = counts[egg.id] ?? 0;
                return <Pressable key={egg.id} accessibilityRole="button" accessibilityLabel={`${egg.name}${egg.form ? `，${egg.form}` : ''}，${count > 0 ? `已收集 ${count} 枚` : '未收集'}，点击记录数量`} disabled={busy} onPress={() => setSelected(egg)} style={({ pressed }) => [styles.eggSlot, pressed && styles.pressed]}>
                  <View style={[styles.eggCard, !count && styles.missing]}>
                    <Image source={count > 0 ? shinyEggImages[egg.id].color : shinyEggImages[egg.id].gray} style={[styles.eggImage, count === 0 && styles.uncollectedImage]} resizeMode="contain" />
                    {count > 0 ? <View style={styles.quantityBadge}><Text adjustsFontSizeToFit numberOfLines={1} style={styles.quantityText}>x{count}</Text></View> : null}
                  </View>
                  <Text style={[styles.eggName, count === 0 && styles.uncollectedName]} numberOfLines={2}>{egg.name}</Text>
                  {egg.form ? <Text style={styles.form} numberOfLines={2}>{egg.form}</Text> : null}
                </Pressable>;
              })}
            </View>
            {section.visible.length === 0 ? <Text style={styles.empty}>{emptyLabel}</Text> : null}
          </View>)}
          {!visibleSections.length && <Text style={styles.empty}>{emptyLabel}</Text>}
        </>}
      </CollectionScroll>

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
  content: { paddingHorizontal: 12, gap: 5, flexGrow: 1, backgroundColor: t.dark ? t.colors.surface : palette.paper },
  timelineButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.card },
  total: { color: t.dark ? palette.white : palette.eggInk, fontSize: 25, fontWeight: '900' },
  limit: { color: t.dark ? palette.white : palette.eggInk, fontSize: 13, fontWeight: '700' },
  progressTrack: { height: 6, backgroundColor: palette.track, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: palette.jade, borderRadius: 4 },
  note: { color: t.colors.muted, fontSize: font.caption, lineHeight: 16, marginTop: 9 },
  seasonBar: { flexGrow: 0 },
  seasons: { gap: 5, paddingVertical: 1 },
  season: { borderRadius: 20, borderWidth: 1, borderColor: t.colors.line, minWidth: 39, minHeight: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  active: { backgroundColor: palette.jade, borderColor: palette.jade },
  seasonHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4, marginTop: 1 },
  seasonText: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 },
  seasonTitle: { color: t.colors.ink, fontSize: 16, fontWeight: '900' },
  seasonDetail: { color: t.colors.muted, fontSize: font.caption },
  missingPill: { color: t.dark ? palette.eggLight : palette.eggAccent, fontSize: 14, fontWeight: '800' },
  eggGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  eggSlot: { width: '20%', paddingHorizontal: 1, marginBottom: 5 },
  eggCard: { alignSelf: 'center', width: '81%', maxWidth: 72, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  missing: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 48, borderColor: t.colors.subtle },
  eggImage: { width: '96%', height: '96%' },
  uncollectedImage: { opacity: 0.45 },
  quantityBadge: { position: 'absolute', bottom: 1, right: 0, backgroundColor: palette.jade, borderRadius: 12, minWidth: 19, maxWidth: '90%', paddingHorizontal: 3, paddingVertical: 1 },
  quantityText: { color: palette.white, fontSize: font.caption, fontWeight: '900', textAlign: 'center' },
  eggName: { color: t.colors.ink, textAlign: 'center', fontSize: 12, fontWeight: '700', marginTop: 1 },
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
