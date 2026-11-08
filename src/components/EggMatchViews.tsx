import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { EggMatch } from '../rocom';
import { font, radius, Theme, useThemedStyles } from '../theme';
import { CachedImage } from './CachedImage';

// 精灵属性色是游戏语义色，不跟随主题调整。
const typeColors: Record<string, string> = { 萌: '#E58AAF', 冰: '#7EBEDB', 水: '#6FAED9', 幽: '#9F74C4', 火: '#E08460', 翼: '#6CBAB3', 草: '#74B386', 机械: '#65B3A7', 魔: '#CF7084', 普通: '#A8A39B', 土: '#B89566', 电: '#DFB84B', 毒: '#A47CB8', 武: '#C0886E', 龙: '#8380C4', 石: '#A39E86', 虫: '#A1B868' };

function PetImage({ item, size }: { item: EggMatch; size: number }) {
  const styles = useThemedStyles(makeStyles);
  const [failed, setFailed] = useState<string>();
  return item.image && failed !== item.image
    ? <CachedImage source={{ uri: item.image }} style={{ width: size, height: size }} onError={() => setFailed(item.image)} accessibilityLabel={item.name} />
    : <Text style={styles.fallback}>✦</Text>;
}

function SizeBadge({ item }: { item: EggMatch }) {
  const styles = useThemedStyles(makeStyles);
  if (!item.sizeHint) return null;
  return (
    <View style={styles.sizeBadge}>
      <Image source={item.sizeHint === '大块头' ? require('../../assets/medals/huge.png') : require('../../assets/medals/mini.png')} style={styles.medalIcon} />
      <Text style={styles.sizeText}>{item.sizeHint}</Text>
    </View>
  );
}

function TypeBadges({ item }: { item: EggMatch }) {
  const styles = useThemedStyles(makeStyles);
  return <View style={styles.types}>{item.typeLabel?.split(' / ').slice(0, 2).map((name) => (
    <View key={name} accessibilityLabel={`${name}属性`} style={[styles.typeCircle, { backgroundColor: typeColors[name] || '#9DA8BC' }]}><Text style={styles.typeText}>{name.slice(0, 1)}</Text></View>
  ))}</View>;
}

export function EggGridCard({ item, width, showSize }: { item: EggMatch; width: number; showSize: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={{ width }}>
      <View style={styles.card}>
        <View style={[styles.artwork, { height: width * 0.78 }]}>
          <PetImage item={item} size={width * 0.7} />
          <View style={[styles.percentBadge, !item.matchLabel && styles.percentBadgeRange]}>
            <Text style={[styles.percentText, !item.matchLabel && styles.percentTextRange]} numberOfLines={1}>{item.matchLabel || '仅范围匹配'}</Text>
          </View>
        </View>
        <View style={styles.cardMeta}>
          <View style={styles.numberBadge}><Text style={styles.numberText} numberOfLines={1}>{item.hasRideTalent ? '概率同乘' : item.handbookNo || `#${item.id}`}</Text></View>
          <TypeBadges item={item} />
        </View>
        <View style={styles.nameBar}>
          <Text style={styles.cardName} numberOfLines={2}>{item.name}</Text>
          {item.formLabel ? <Text style={styles.formText} numberOfLines={1}>{item.formLabel}</Text> : null}
        </View>
      </View>
      {showSize ? <View style={styles.sizeSlot}><SizeBadge item={item} /></View> : null}
    </View>
  );
}

export function EggListRow({ item, showSize }: { item: EggMatch; showSize: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const percent = item.matchPercent;
  const barColor = percent !== undefined && percent >= 60 ? styles.barHigh.color : percent !== undefined && percent >= 30 ? styles.barMid.color : styles.barLow.color;
  return (
    <View style={styles.listRow}>
      <View style={styles.listAvatar}><PetImage item={item} size={66} /></View>
      <View style={styles.listBody}>
        <View style={styles.listTop}>
          <Text style={styles.listName} numberOfLines={2}>{item.name}</Text>
          <Text style={[styles.listPercent, percent === undefined && styles.listPercentRange]}>{item.matchLabel ? `匹配度 ${item.matchLabel}` : '仅范围匹配'}</Text>
        </View>
        {percent !== undefined ? (
          <View style={styles.progressTrack} accessibilityLabel={`匹配度 ${item.matchLabel}`}>
            <View style={[styles.progressFill, { width: `${percent}%`, minWidth: item.matchLabel?.startsWith('<') ? 3 : 0, backgroundColor: barColor }]} />
          </View>
        ) : null}
        <View style={styles.listMeta}>
          {item.hasRideTalent ? <View style={styles.rideBadge}><Text style={styles.rideText}>概率同乘</Text></View> : null}
          {showSize ? <SizeBadge item={item} /> : null}
          <TypeBadges item={item} />
          <Text style={styles.listNumber}>{item.handbookNo ? `图鉴 ${item.handbookNo}` : `#${item.id}`}{item.formLabel ? ` · ${item.formLabel}` : ''}</Text>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  fallback: { fontSize: 26, color: t.colors.primary },
  card: { borderWidth: 1, borderColor: t.colors.cardGlassBorder, borderRadius: radius.md, backgroundColor: t.colors.cardGlass, overflow: 'hidden' },
  artwork: { alignItems: 'center', justifyContent: 'center', paddingTop: 6 },
  percentBadge: { position: 'absolute', top: 7, right: 7, backgroundColor: t.colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 3, maxWidth: '72%' },
  percentBadgeRange: { backgroundColor: t.colors.surfaceMuted },
  percentText: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '900' },
  percentTextRange: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  cardMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingBottom: 6, paddingTop: 2 },
  numberBadge: { backgroundColor: t.colors.primaryPale, borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 6, flexShrink: 1 },
  numberText: { fontSize: font.caption, color: t.colors.primaryDark, fontWeight: '800' },
  types: { flexDirection: 'row', gap: 3 },
  typeCircle: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  typeText: { fontSize: font.caption, fontWeight: '900', color: '#fff' },
  nameBar: { backgroundColor: t.colors.cardGlass, minHeight: 30, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: t.colors.lineSoft },
  cardName: { color: t.colors.ink, fontSize: font.meta, fontWeight: '800', textAlign: 'center' },
  formText: { color: t.colors.muted, fontSize: font.caption, textAlign: 'center', marginTop: 2 },
  sizeSlot: { minHeight: 24, alignItems: 'center', justifyContent: 'center', paddingTop: 5 },
  sizeBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: t.colors.cream, borderWidth: 1, borderColor: t.colors.goldBorder, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 },
  medalIcon: { width: 14, height: 14 },
  sizeText: { color: t.colors.goldDark, fontSize: font.caption, fontWeight: '700' },
  barHigh: { color: t.colors.green },
  barMid: { color: t.colors.gold },
  barLow: { color: t.colors.primary },
  listRow: { flex: 1, flexDirection: 'row', gap: 11, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.line },
  listAvatar: { width: 69, height: 69, borderRadius: 35, backgroundColor: t.colors.primaryPale, justifyContent: 'center', alignItems: 'center' },
  listBody: { flex: 1, minWidth: 0, justifyContent: 'center' },
  listTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  listName: { fontSize: font.title, color: t.colors.ink, fontWeight: '900', flexShrink: 1 },
  listPercent: { fontSize: font.body, fontWeight: '800', color: t.colors.primaryDark },
  listPercentRange: { color: t.colors.muted, fontSize: font.label },
  progressTrack: { height: 7, marginTop: 9, borderRadius: 4, backgroundColor: t.colors.surfaceMuted, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  listMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 9 },
  rideBadge: { backgroundColor: t.colors.primarySoft, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 4 },
  rideText: { fontSize: font.caption, color: t.colors.primaryDark, fontWeight: '800' },
  listNumber: { fontSize: font.caption, color: t.colors.muted },
});
