import { accountScreen, type AccountProps } from '../components/AccountScreen';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { ImageStyle, StyleProp } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import { useFocusEffect } from 'expo-router';
import { ActionButton, Page, PageHeader, Panel } from '../components/ui';
import { GlassCardSwatch } from '../components/GlassCardSwatch';
import { CachedImage } from '../components/CachedImage';
import { loadGlassRecords, type GlassRecord } from '../glass-store';
import { glassCardSource } from '../data/glass-card-images';
import {
  buildGlassColorBuckets, glassColorTotals,
  type GlassColorBucket, type GlassColorFamilyKey, type GlassColorItem,
} from '../glass-colors';
import { isShiningPet } from '../local-profile';
import { useLocalProfile } from '../hooks/useLocalProfile';
import { collectionColors as palette, font, Theme, useTheme, useThemedStyles } from '../theme';

// 导出长图的逻辑宽度。最终像素宽度固定为 1080，高度按实际排版等比换算。
const EXPORT_WIDTH = 720;
const EXPORT_PIXEL_WIDTH = 1080;
const GRID_COLUMNS = 4;
// 异色精灵头像：与家园 / 查蛋页使用同一套游戏 CDN 地址；没有异色图标的种类会自动回退。
const shinyIconUrl = (id: string) => `https://game.gtimg.cn/images/rocom/rocodata/jingling/${id}/icon_yise.png`;

export default accountScreen(GlassColorsScreen);

function GlassColorsScreen({ scope }: AccountProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { profile } = useLocalProfile();
  const [records, setRecords] = useState<GlassRecord[]>([]);
  const [readState, setReadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reloadCount, setReloadCount] = useState(0);
  const [filter, setFilter] = useState<'all' | GlassColorFamilyKey>('all');
  const [showPet, setShowPet] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportBoardOpen, setExportBoardOpen] = useState(false);
  const exportRef = useRef<View>(null);
  const exportHeight = useRef(0);
  const exportState = useRef({ total: 0, settled: 0, layoutReady: false, finished: false });
  const exportTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useFocusEffect(useCallback(() => {
    void reloadCount; // 重试按钮递增它会重新触发读取。
    let alive = true;
    loadGlassRecords(scope).then((loaded) => {
      if (alive) { setRecords(loaded); setReadState('ready'); }
    }, () => { if (alive) setReadState('error'); });
    return () => { alive = false; };
  }, [reloadCount, scope]));

  const buckets = useMemo(() => buildGlassColorBuckets(records), [records]);
  const totals = useMemo(() => glassColorTotals(records), [records]);
  const activeBucket = filter === 'all' ? null : buckets.find((bucket) => bucket.family.key === filter) ?? null;

  // 本地档案里记录了每个精灵个体的 mutation：位 1 表示异色。用同编号的异色头像显示。
  const shinyPets = useMemo(() => {
    const ids = new Set<string>();
    const handbookNos = new Set<string>();
    for (const pet of profile?.pets ?? []) {
      if (!isShiningPet(pet)) continue;
      ids.add(pet.id);
      if (pet.handbookNo) handbookNos.add(pet.handbookNo);
    }
    return { ids, handbookNos };
  }, [profile]);
  const isShiny = useCallback((item: GlassColorItem) => {
    if (item.speciesId) return shinyPets.ids.has(item.speciesId);
    return Boolean(item.handbookNo && shinyPets.handbookNos.has(item.handbookNo));
  }, [shinyPets]);
  const listExtra = useMemo(() => ({ showPet, shinyPets }), [showPet, shinyPets]);

  const rowCount = useMemo(() => buckets.reduce((max, bucket) => Math.max(max, bucket.items.length), 0), [buckets]);
  const allRows = useMemo(() => Array.from({ length: rowCount }, (_, index) => index), [rowCount]);
  const gridChunks = useMemo(() => {
    if (!activeBucket) return [] as GlassColorItem[][];
    const chunks: GlassColorItem[][] = [];
    for (let index = 0; index < activeBucket.items.length; index += GRID_COLUMNS) {
      chunks.push(activeBucket.items.slice(index, index + GRID_COLUMNS));
    }
    return chunks;
  }, [activeBucket]);

  const saveToLibrary = async (uri: string) => {
    try {
      let permission = await MediaLibrary.getPermissionsAsync(true);
      if (!permission.granted) permission = await MediaLibrary.requestPermissionsAsync(true);
      if (!permission.granted) {
        Alert.alert('没有相册权限', '可以改用「分享」把长图发给其他应用。');
        return;
      }
      await MediaLibrary.Asset.create(uri);
      Alert.alert('已保存', '长图已保存到系统相册。');
    } catch (error) {
      Alert.alert('保存失败', error instanceof Error ? error.message : '长图未能保存到相册。');
    }
  };

  const shareImage = async (uri: string) => {
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('无法分享', '这台设备没有可用的系统分享。');
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: '炫彩统计长图' });
    } catch (error) {
      Alert.alert('分享失败', error instanceof Error ? error.message : '长图未能分享。');
    }
  };

  useEffect(() => () => {
    if (exportTimer.current) clearTimeout(exportTimer.current);
  }, []);

  const finishExport = async () => {
    try {
      // 图片刚完成加载，等一帧让 native view 把图片真正画上去。
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await new Promise<void>((resolve) => setTimeout(resolve, 60));
      const targetHeight = Math.round(EXPORT_PIXEL_WIDTH * exportHeight.current / EXPORT_WIDTH);
      const uri = await captureRef(exportRef, {
        format: 'png', quality: 1, result: 'tmpfile',
        width: EXPORT_PIXEL_WIDTH, height: targetHeight,
      });
      Alert.alert(`长图已生成（${EXPORT_PIXEL_WIDTH}×${targetHeight}）`, '保存到相册，或分享给其他应用。', [
        { text: '保存到相册', onPress: () => void saveToLibrary(uri) },
        { text: '分享', onPress: () => void shareImage(uri) },
        { text: '取消', style: 'cancel' },
      ]);
    } catch (error) {
      Alert.alert('导出失败', error instanceof Error ? error.message : '长图没有生成，请稍后再试。');
    } finally {
      if (exportTimer.current) { clearTimeout(exportTimer.current); exportTimer.current = null; }
      exportState.current.finished = true;
      setExporting(false);
      setExportBoardOpen(false);
    }
  };

  const maybeRunExport = () => {
    const state = exportState.current;
    if (state.finished || !state.layoutReady || state.settled < state.total) return;
    state.finished = true;
    void finishExport();
  };

  const onExportImageSettle = () => {
    const state = exportState.current;
    if (state.finished) return;
    state.settled += 1;
    maybeRunExport();
  };

  const onExportBoardLayout = (height: number) => {
    exportHeight.current = height;
    exportState.current.layoutReady = true;
    maybeRunExport();
  };

  // 离屏长图只在用户点「导出长图」时才挂载：进入页面不再同时排版两整份 8 列色卡。
  const exportImage = () => {
    if (exporting) return;
    let total = 0;
    for (const bucket of buckets) {
      for (const item of bucket.items) {
        if (glassCardSource(item.card)) total += 1;
        if (showPet) {
          const uri = isShiny(item) && item.speciesId ? shinyIconUrl(item.speciesId) : item.icon;
          if (uri) total += 1;
        }
      }
    }
    exportHeight.current = 0;
    exportState.current = { total, settled: 0, layoutReady: false, finished: false };
    setExporting(true);
    setExportBoardOpen(true);
    if (exportTimer.current) clearTimeout(exportTimer.current);
    exportTimer.current = setTimeout(() => {
      const state = exportState.current;
      if (!state.finished) {
        state.finished = true;
        void finishExport();
      }
    }, 6000);
  };

  if (readState !== 'ready' || !records.length) {
    return (
      <Page>
        <PageHeader title="色系统计" back />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {readState === 'loading' ? (
            <Panel style={styles.state}><ActivityIndicator color={colors.primary} /><Text style={styles.muted}>正在读取本机炫彩记录…</Text></Panel>
          ) : readState === 'error' ? (
            <Panel style={styles.state}>
              <Text style={styles.errorText}>无法读取本机炫彩记录。</Text>
              <ActionButton title="重新读取" tone="soft" compact onPress={() => { setReadState('loading'); setReloadCount((count) => count + 1); }} />
            </Panel>
          ) : (
            <Panel style={styles.state}>
              <Text style={styles.stateTitle}>还没有可统计的色卡</Text>
              <Text style={styles.muted}>在「炫彩统计」页面登记色卡或更新收藏后再回来。</Text>
            </Panel>
          )}
        </ScrollView>
      </Page>
    );
  }

  const renderAllRow = ({ item: rowIndex }: { item: number }) => (
    <View style={styles.columns}>
      {buckets.map((bucket) => {
        const item = bucket.items[rowIndex];
        return (
          <View key={bucket.family.key} style={styles.column}>
            {rowIndex === 0 ? (
              <View style={[styles.columnHead, { backgroundColor: bucket.family.color }]}>
                <Text style={[styles.columnHeadLabel, { color: bucket.family.ink }]} numberOfLines={1} adjustsFontSizeToFit>{bucket.family.label}</Text>
                <Text style={[styles.columnHeadCount, { color: bucket.family.ink }]}>{bucket.cardCount}</Text>
              </View>
            ) : null}
            {item ? <ColorColumnTile item={item} showPet={showPet} shiny={isShiny(item)} /> : null}
          </View>
        );
      })}
    </View>
  );

  const renderGridRow = ({ item: chunk }: { item: GlassColorItem[] }) => (
    <View style={styles.gridRow}>
      {chunk.map((entry) => (
        <ColorGridTile key={entry.key} item={entry} showPet={showPet} shiny={isShiny(entry)} />
      ))}
      {Array.from({ length: GRID_COLUMNS - chunk.length }, (_, index) => <View key={`gap-${index}`} style={styles.gridTile} />)}
    </View>
  );

  return (
    <Page>
      <PageHeader title="色系统计" back />
      <View style={styles.controls}>
        <View style={styles.controlRow}>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>色卡中显示精灵</Text>
            <Switch value={showPet} onValueChange={setShowPet} trackColor={{ false: colors.line, true: colors.primaryBorder }}
              thumbColor={showPet ? colors.primary : '#fff'} ios_backgroundColor={colors.line} accessibilityLabel="色卡中显示精灵" />
          </View>
          <ActionButton title={exporting ? '导出中…' : '导出长图'} compact onPress={exportImage} disabled={exporting} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: filter === 'all' }} onPress={() => setFilter('all')}
            style={[styles.chip, styles.chipAll, filter === 'all' && styles.chipSelected]}>
            <Text style={styles.chipAllText}>全部</Text>
            <Text style={styles.chipCount}>{totals.cardCount}</Text>
          </Pressable>
          {buckets.map((bucket) => (
            <Pressable key={bucket.family.key} accessibilityRole="button" accessibilityLabel={`${bucket.family.label}，${bucket.cardCount} 张色卡`}
              accessibilityState={{ selected: filter === bucket.family.key }} onPress={() => setFilter(bucket.family.key)}
              style={[styles.chip, { backgroundColor: bucket.family.color }, filter === bucket.family.key && styles.chipSelected]}>
              <Text style={[styles.chipText, { color: bucket.family.ink }]}>{bucket.family.label}</Text>
              <Text style={[styles.chipCount, { color: bucket.family.ink }]}>{bucket.cardCount}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {filter !== 'all' && activeBucket ? (
          <Text style={styles.filterTitle}>{activeBucket.family.label} · {activeBucket.cardCount} 张 · {activeBucket.speciesCount} 种精灵</Text>
        ) : null}
      </View>

      {filter === 'all' ? (
        <FlatList
          key="all"
          data={allRows}
          keyExtractor={(row) => `all-${row}`}
          renderItem={renderAllRow}
          extraData={listExtra}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={5}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
        />
      ) : activeBucket ? (
        <FlatList
          key={`grid-${activeBucket.family.key}`}
          data={gridChunks}
          keyExtractor={(chunk) => chunk[0]?.key ?? 'empty'}
          renderItem={renderGridRow}
          extraData={listExtra}
          initialNumToRender={5}
          maxToRenderPerBatch={5}
          windowSize={5}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
        />
      ) : <Text style={styles.muted}>这个颜色下没有色卡。</Text>}

      {exportBoardOpen ? (
        <View pointerEvents="none" style={styles.exportOffscreen}>
          <View
            ref={exportRef}
            collapsable={false}
            onLayout={(event) => onExportBoardLayout(event.nativeEvent.layout.height)}
            style={styles.exportBoard}>
            <Text style={styles.exportTitle}>炫彩统计</Text>
            <Text style={styles.exportSubtitle}>共 {totals.cardCount} 张色卡 · {totals.speciesCount} 种精灵</Text>
            <ColorColumns buckets={buckets} showPet={showPet} isShiny={isShiny} onImageSettle={onExportImageSettle} />
            <Text style={styles.exportFooter}>洛克助手 · 色卡按主色归类</Text>
          </View>
        </View>
      ) : null}
    </Page>
  );
}

function ColorPetImage({ item, shiny, style, onSettled }: {
  item: GlassColorItem; shiny: boolean; style: StyleProp<ImageStyle>; onSettled?: () => void;
}) {
  const [failedShiny, setFailedShiny] = useState(false);
  const settled = useRef(false);
  const useShiny = shiny && Boolean(item.speciesId) && !failedShiny;
  const uri = useShiny ? shinyIconUrl(item.speciesId!) : item.icon;
  const settle = () => {
    if (settled.current) return;
    settled.current = true;
    onSettled?.();
  };
  if (!uri) return null;
  return (
    <CachedImage
      source={{ uri }} style={style} contentFit="contain"
      onLoad={settle}
      onError={() => {
        if (useShiny) {
          setFailedShiny(true);
          if (!item.icon) settle();
        } else settle();
      }}
    />
  );
}

/** 全部颜色时的竖列（和截图一致：每列一个颜色，列里从上到下是这一色的色卡）。 */
function ColorColumns({ buckets, showPet, isShiny, onImageSettle }: {
  buckets: GlassColorBucket[]; showPet: boolean; isShiny: (item: GlassColorItem) => boolean; onImageSettle?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.columns}>
      {buckets.map((bucket) => (
        <View key={bucket.family.key} style={styles.column}>
          <View style={[styles.columnHead, { backgroundColor: bucket.family.color }]}>
            <Text style={[styles.columnHeadLabelLarge, { color: bucket.family.ink }]} numberOfLines={1} adjustsFontSizeToFit>{bucket.family.label}</Text>
            <Text style={[styles.columnHeadCountLarge, { color: bucket.family.ink }]}>{bucket.cardCount}</Text>
          </View>
          {bucket.items.map((item) => (
            <View key={item.key} style={styles.columnTile}>
              <View style={styles.columnCard}>
                <GlassCardSwatch card={item.card} style={styles.cardFill} onLoad={onImageSettle} onError={onImageSettle} />
                {showPet ? <ColorPetImage item={item} shiny={isShiny(item)} style={styles.columnPet} onSettled={onImageSettle} /> : null}
                {item.count > 1 ? <View style={styles.countBadge}><Text style={styles.countBadgeText}>×{item.count}</Text></View> : null}
              </View>
              {showPet ? <Text style={styles.columnNameLarge} numberOfLines={1}>{item.name}</Text> : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function ColorColumnTile({ item, showPet, shiny, onImageSettle }: {
  item: GlassColorItem; showPet: boolean; shiny: boolean; onImageSettle?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.columnTile}>
      <View style={styles.columnCard}>
        <GlassCardSwatch card={item.card} style={styles.cardFill} onLoad={onImageSettle} onError={onImageSettle} />
        {showPet ? <ColorPetImage item={item} shiny={shiny} style={styles.columnPet} onSettled={onImageSettle} /> : null}
        {item.count > 1 ? <View style={styles.countBadge}><Text style={styles.countBadgeText}>×{item.count}</Text></View> : null}
      </View>
      {showPet ? <Text style={styles.columnName} numberOfLines={1}>{item.name}</Text> : null}
    </View>
  );
}

function ColorGridTile({ item, showPet, shiny }: { item: GlassColorItem; showPet: boolean; shiny: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.gridTile}>
      <View style={styles.gridCard}>
        <GlassCardSwatch card={item.card} style={styles.cardFill} />
        {showPet ? <ColorPetImage item={item} shiny={shiny} style={styles.gridPet} /> : null}
        {item.count > 1 ? <View style={styles.countBadge}><Text style={styles.countBadgeText}>×{item.count}</Text></View> : null}
      </View>
      <Text style={styles.gridName} numberOfLines={1}>{item.name}</Text>
      {!showPet ? <Text style={styles.gridCount}>{item.count} 张</Text> : null}
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 30, gap: 8 },
  state: { alignItems: 'center', paddingVertical: 30, gap: 10 },
  stateTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  muted: { color: t.colors.muted, fontSize: font.label, lineHeight: 18 },
  errorText: { color: t.colors.red, fontSize: font.meta, lineHeight: 18 },

  controls: { paddingHorizontal: 12, gap: 6, paddingTop: 2 },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  toggleLabel: { color: t.colors.inkSoft, fontSize: font.label, fontWeight: '800' },

  chipRow: { gap: 6, paddingVertical: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32, paddingHorizontal: 10, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  chipSelected: { borderColor: t.colors.ink },
  chipAll: { backgroundColor: t.colors.surfaceMuted },
  chipAllText: { color: t.colors.ink, fontSize: font.label, fontWeight: '900' },
  chipText: { fontSize: font.label, fontWeight: '900' },
  chipCount: { fontSize: font.label, fontWeight: '800', fontVariant: ['tabular-nums'] },

  listContent: { paddingHorizontal: 12, paddingBottom: 30 },

  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  column: { flex: 1, minWidth: 0 },
  columnHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 5, paddingVertical: 2, minHeight: 20 },
  columnHeadLabel: { fontSize: 10, fontWeight: '900' },
  columnHeadLabelLarge: { fontSize: 17, fontWeight: '900' },
  columnHeadCount: { fontSize: 9, fontWeight: '800', fontVariant: ['tabular-nums'] },
  columnHeadCountLarge: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  columnTile: { marginTop: 3 },
  columnCard: { width: '100%', aspectRatio: 280 / 154, borderRadius: 4, overflow: 'hidden' },
  cardFill: { width: '100%', height: '100%' },
  columnPet: { position: 'absolute', right: '4%', bottom: 0, width: '62%', height: '100%' },
  columnName: { color: t.colors.inkSoft, fontSize: 8, textAlign: 'center', marginTop: 1 },
  columnNameLarge: { color: t.colors.inkSoft, fontSize: 13, textAlign: 'center', marginTop: 2 },
  countBadge: { position: 'absolute', right: 1, bottom: 1, borderRadius: 3, paddingHorizontal: 3, backgroundColor: 'rgba(0,0,0,0.55)' },
  countBadgeText: { color: '#fff', fontSize: 8, fontWeight: '800', fontVariant: ['tabular-nums'] },

  filterTitle: { color: t.colors.inkSoft, fontSize: font.label, fontWeight: '800', marginTop: 2 },
  gridRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  gridTile: { flex: 1, minWidth: 0 },
  gridCard: { width: '100%', aspectRatio: 280 / 154, borderRadius: 8, overflow: 'hidden' },
  gridPet: { position: 'absolute', right: '4%', bottom: 0, width: '62%', height: '100%' },
  gridName: { color: t.colors.ink, fontSize: font.label, fontWeight: '800', marginTop: 3, textAlign: 'center' },
  gridCount: { color: t.colors.muted, fontSize: font.caption, textAlign: 'center' },

  exportOffscreen: { position: 'absolute', left: -9999, top: 0 },
  exportBoard: { width: EXPORT_WIDTH, padding: 16, backgroundColor: palette.paper },
  exportTitle: { color: palette.glassInk, fontSize: 30, fontWeight: '900' },
  exportSubtitle: { color: palette.glassInk, opacity: 0.7, fontSize: 16, fontWeight: '700', marginTop: 4, marginBottom: 10 },
  exportFooter: { color: palette.glassInk, opacity: 0.55, fontSize: 13, textAlign: 'center', marginTop: 10 },
});
