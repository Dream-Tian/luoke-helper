import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { HomeSceneItem, HomeSceneItemKind, HomeScenePair, projectHomeScene } from '../home-scene';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { CachedImage } from './CachedImage';

export const sceneKindLabels: Record<HomeSceneItemKind, string> = { pet: '精灵', furniture: '家具', egg: '蛋' };
const kinds: HomeSceneItemKind[] = ['pet', 'furniture', 'egg'];

export function ScenePortrait({ item, size = 34 }: { item: HomeSceneItem; size?: number }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState<string[]>([]);
  const image = [item.image, item.fallbackImage].find((uri) => uri && !failed.includes(uri));
  return image ? <CachedImage source={{ uri: image }} style={{ width: size, height: size }} onError={() => setFailed((previous) => [...previous, image])} />
    : <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      {item.kind === 'egg' ? <Path d="M16 4C10 4 6 15 6 21a10 9 0 0 0 20 0C26 15 22 4 16 4Z" fill={colors.cream} stroke={colors.goldDark} strokeWidth={1.7} />
        : item.kind === 'furniture' ? <Path d="M7 6h18v20H7zM11 11h10M11 16h10M11 21h5" fill={colors.lilac} stroke={colors.lilacText} strokeWidth={1.8} strokeLinejoin="round" />
          : <Path d="m16 4 3.5 8.5L28 16l-8.5 3.5L16 28l-3.5-8.5L4 16l8.5-3.5Z" fill={colors.primarySoft} stroke={colors.primaryDark} strokeWidth={1.7} />}
    </Svg>;
}

function Marker({ item, left, top, selected, onSelect }: { item: HomeSceneItem; left: number; top: number; selected: boolean; onSelect: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const furniture = item.kind === 'furniture';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${sceneKindLabels[item.kind]} ${item.name}`}
      accessibilityState={{ selected }}
      onPress={onSelect}
      style={[styles.marker, { left: left - 30, top: top - 18, zIndex: selected ? 10 : furniture ? 1 : 3 }]}>
      {furniture ? <View style={styles.furnitureTarget}><View style={[styles.furnitureDot, selected && styles.furnitureDotSelected]} /></View>
        : <View style={[styles.portrait, item.kind === 'egg' && styles.eggPortrait, selected && styles.portraitSelected]}><ScenePortrait item={item} size={30} /></View>}
      {!furniture || selected ? <Text numberOfLines={1} style={[styles.markerName, selected && styles.markerNameSelected]}>{item.name}</Text> : null}
    </Pressable>
  );
}

export function HomeSceneMap({ items, pairs, selectedId, activePairId, onSelect }: {
  items: HomeSceneItem[];
  pairs: HomeScenePair[];
  selectedId?: string;
  activePairId?: string;
  onSelect: (item: HomeSceneItem) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const kindColors = { pet: colors.primary, furniture: colors.lilacText, egg: colors.goldDark };
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [layers, setLayers] = useState<HomeSceneItemKind[]>(kinds);
  const visible = useMemo(() => items.filter((item) => layers.includes(item.kind)), [items, layers]);
  const height = 330;
  const mapWidth = Math.max(width, 1) * zoom;
  const mapHeight = height * zoom;
  const positions = useMemo(() => projectHomeScene(visible, mapWidth, mapHeight, 44), [visible, mapWidth, mapHeight]);
  const lines = pairs.flatMap((pair) => {
    const from = positions.get(pair.femaleId);
    const to = positions.get(pair.maleId);
    return from && to ? [{ pair, from, to }] : [];
  });
  // Furniture is drawn first so a nest cannot cover its resident's portrait.
  const markers = [...visible].sort((left, right) => Number(left.kind !== 'furniture') - Number(right.kind !== 'furniture'));

  return (
    <View style={styles.wrapper}>
      <View style={styles.toolbar}>
        <Text style={styles.hint}>俯视布局 · 点击查看</Text>
        <View style={styles.zoomControls}>
          <Pressable accessibilityRole="button" accessibilityLabel="缩小布局" disabled={zoom <= 1} onPress={() => setZoom((value) => value - 0.5)} style={[styles.zoomButton, zoom <= 1 && styles.disabled]}><Text style={styles.zoomText}>−</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="重置布局缩放" onPress={() => setZoom(1)} style={styles.zoomReset}><Text style={styles.zoomLabel}>{zoom}×</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="放大布局" disabled={zoom >= 3} onPress={() => setZoom((value) => value + 0.5)} style={[styles.zoomButton, zoom >= 3 && styles.disabled]}><Text style={styles.zoomText}>+</Text></Pressable>
        </View>
      </View>
      <View style={styles.viewport} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <ScrollView horizontal nestedScrollEnabled bounces={false} showsHorizontalScrollIndicator={zoom > 1}>
          <ScrollView nestedScrollEnabled bounces={false} style={{ width: mapWidth, height }} showsVerticalScrollIndicator={zoom > 1}>
            <View style={{ width: mapWidth, height: mapHeight }}>
              <Svg pointerEvents="none" width={mapWidth} height={mapHeight} style={StyleSheet.absoluteFill}>
                {[1, 2, 3].map((index) => <React.Fragment key={index}>
                  <Line x1={mapWidth * index / 4} y1={0} x2={mapWidth * index / 4} y2={mapHeight} stroke={colors.line} strokeWidth={1} strokeDasharray="3 6" />
                  <Line x1={0} y1={mapHeight * index / 4} x2={mapWidth} y2={mapHeight * index / 4} stroke={colors.line} strokeWidth={1} strokeDasharray="3 6" />
                </React.Fragment>)}
                {lines.map(({ pair, from, to }) => <Line key={pair.id} x1={from.left} y1={from.top} x2={to.left} y2={to.top} stroke={colors.rose} strokeWidth={activePairId === pair.id || selectedId === pair.femaleId || selectedId === pair.maleId ? 3 : 1.8} strokeDasharray="6 4" opacity={activePairId && activePairId !== pair.id ? 0.22 : 0.85} />)}
              </Svg>
              {markers.map((item) => {
                const position = positions.get(item.id);
                return position ? <Marker key={item.id} item={item} {...position} selected={selectedId === item.id} onSelect={() => onSelect(item)} /> : null;
              })}
              {!positions.size ? <View style={styles.empty}><Text style={styles.hint}>{visible.length ? '这些对象暂未返回坐标' : '当前图层没有对象'}</Text></View> : null}
            </View>
          </ScrollView>
        </ScrollView>
      </View>
      <View style={styles.legend}>
        {kinds.map((kind) => <Pressable key={kind} accessibilityRole="button" accessibilityLabel={`${layers.includes(kind) ? '隐藏' : '显示'}${sceneKindLabels[kind]}图层`} accessibilityState={{ selected: layers.includes(kind) }} onPress={() => setLayers((previous) => previous.includes(kind) ? previous.filter((value) => value !== kind) : [...previous, kind])} style={[styles.layer, !layers.includes(kind) && styles.layerOff]}><View style={[styles.legendDot, { backgroundColor: kindColors[kind], borderRadius: kind === 'furniture' ? 2 : 5 }]} /><Text style={styles.layerText}>{sceneKindLabels[kind]}</Text></Pressable>)}
        <Text style={styles.pairLegend}>┄ 配对</Text>
      </View>
      <Text style={styles.note}>按场景坐标等比绘制；放大后可拖动查看。</Text>
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  wrapper: { gap: 9, marginTop: 8 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hint: { color: t.colors.muted, fontSize: font.label },
  zoomControls: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  zoomButton: { width: 30, height: 30, borderRadius: radius.xs, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  zoomText: { color: t.colors.primaryDark, fontSize: 19, fontWeight: '700' },
  zoomReset: { minWidth: 38, minHeight: 30, alignItems: 'center', justifyContent: 'center' },
  zoomLabel: { color: t.colors.inkSoft, fontSize: font.label, fontVariant: ['tabular-nums'] },
  viewport: { height: 330, borderRadius: radius.md, overflow: 'hidden', backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  marker: { position: 'absolute', width: 60, alignItems: 'center', gap: 2 },
  furnitureTarget: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  furnitureDot: { width: 14, height: 14, borderRadius: 3, backgroundColor: t.colors.lilacText, opacity: 0.4, borderWidth: 1, borderColor: t.colors.card },
  furnitureDotSelected: { opacity: 1, width: 18, height: 18, borderColor: t.colors.primaryDark, borderWidth: 2 },
  portrait: { width: 36, height: 36, borderRadius: 18, backgroundColor: t.colors.card, borderWidth: 2, borderColor: t.colors.primaryBorder, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  eggPortrait: { borderColor: t.colors.goldBorder, backgroundColor: t.colors.cream },
  portraitSelected: { borderColor: t.colors.rose, borderWidth: 2.5 },
  markerName: { maxWidth: 66, color: t.colors.ink, fontSize: font.caption, fontWeight: '700', borderRadius: 3, backgroundColor: t.colors.card, paddingHorizontal: 3, overflow: 'hidden' },
  markerNameSelected: { color: t.colors.primaryDark, backgroundColor: t.colors.primarySoft },
  legend: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  layer: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: t.colors.primaryPale, borderRadius: radius.xs, paddingVertical: 7, paddingHorizontal: 9 },
  layerOff: { opacity: 0.35, backgroundColor: t.colors.surfaceMuted },
  legendDot: { width: 8, height: 8 },
  layerText: { fontSize: font.label, color: t.colors.inkSoft, fontWeight: '700' },
  pairLegend: { color: t.colors.rose, fontSize: font.label, marginLeft: 2 },
  note: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 16 },
});
