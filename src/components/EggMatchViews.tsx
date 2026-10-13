import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { EggMatch } from '../rocom';
import { colors } from '../theme';
import { CachedImage } from './CachedImage';

const typeColors: Record<string, string> = { 萌: '#ef78a5', 冰: '#79c4e4', 水: '#68b8e4', 幽: '#a956d4', 火: '#ea7949', 翼: '#60c1b9', 草: '#67b77b', 机械: '#56bbae', 魔: '#d65b72', 普通: '#aaa399', 土: '#bc945a', 电: '#e4b833', 毒: '#a76fbc', 武: '#c58265', 龙: '#7f7bcc', 石: '#a5a083', 虫: '#a5be5d' };

function PetImage({ item, size }: { item: EggMatch; size: number }) {
  const [failed, setFailed] = useState<string>();
  return item.image && failed !== item.image
    ? <CachedImage source={{ uri: item.image }} style={{ width: size, height: size }} onError={() => setFailed(item.image)} accessibilityLabel={item.name} />
    : <Text style={styles.fallback}>✦</Text>;
}

function SizeBadge({ item }: { item: EggMatch }) {
  if (!item.sizeHint) return null;
  return (
    <View style={styles.sizeBadge}>
      <Image source={item.sizeHint === '大块头' ? require('../../assets/medals/huge.png') : require('../../assets/medals/mini.png')} style={styles.medalIcon} />
      <Text style={styles.sizeText}>{item.sizeHint}</Text>
    </View>
  );
}

function TypeBadges({ item }: { item: EggMatch }) {
  return <View style={styles.types}>{item.typeLabel?.split(' / ').slice(0, 2).map((name) => (
    <View key={name} accessibilityLabel={`${name}属性`} style={[styles.typeCircle, { backgroundColor: typeColors[name] || '#a69cbb' }]}><Text style={styles.typeText}>{name.slice(0, 1)}</Text></View>
  ))}</View>;
}

export function EggGridCard({ item, width, showSize }: { item: EggMatch; width: number; showSize: boolean }) {
  return (
    <View style={{ width }}>
      <View style={styles.card}>
        <Text style={[styles.percent, !item.matchLabel && styles.rangeOnly]}>{item.matchLabel || '仅范围匹配'}</Text>
        <View style={[styles.artwork, { height: width * 0.78 }]}><PetImage item={item} size={width * 0.72} /></View>
        <View style={styles.cardMeta}>
          <View style={styles.numberBadge}><Text style={styles.numberText}>{item.hasRideTalent ? '概率同乘' : item.handbookNo || `#${item.id}`}</Text></View>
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
  const percent = item.matchPercent;
  const barColor = percent !== undefined && percent >= 60 ? colors.green : percent !== undefined && percent >= 30 ? colors.gold : colors.purple;
  return (
    <View style={styles.listRow}>
      <View style={styles.listAvatar}><PetImage item={item} size={66} /></View>
      <View style={styles.listBody}>
        <View style={styles.listTop}>
          <Text style={styles.listName} numberOfLines={2}>{item.name}</Text>
          <Text style={[styles.listPercent, percent === undefined && styles.rangeOnly]}>{item.matchLabel ? `匹配度 ${item.matchLabel}` : '仅范围匹配'}</Text>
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

const styles = StyleSheet.create({
  fallback: { fontSize: 26, color: colors.purple },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.card, overflow: 'hidden' },
  percent: { color: colors.purpleDark, fontSize: 13, fontWeight: '900', textAlign: 'center', marginTop: 6 },
  rangeOnly: { color: colors.muted, fontSize: 10 },
  artwork: { alignItems: 'center', justifyContent: 'center' },
  cardMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 2, paddingHorizontal: 4, paddingBottom: 4 },
  numberBadge: { backgroundColor: colors.lavender, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 4, flexShrink: 1 },
  numberText: { fontSize: 8, color: colors.purpleDark, fontWeight: '800' },
  types: { flexDirection: 'row', gap: 3 },
  typeCircle: { width: 15, height: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  typeText: { fontSize: 9, fontWeight: '900', color: '#fff' },
  nameBar: { backgroundColor: colors.page, minHeight: 28, alignItems: 'center', justifyContent: 'center', paddingVertical: 5, paddingHorizontal: 3 },
  cardName: { color: colors.ink, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  formText: { color: colors.muted, fontSize: 8, textAlign: 'center', marginTop: 2 },
  sizeSlot: { minHeight: 23, alignItems: 'center', justifyContent: 'center', paddingTop: 4 },
  sizeBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.cream, borderWidth: 1, borderColor: '#efdfc7', borderRadius: 99, paddingHorizontal: 5, paddingVertical: 2 },
  medalIcon: { width: 13, height: 13 },
  sizeText: { color: '#92652f', fontSize: 9, fontWeight: '700' },
  listRow: { flex: 1, flexDirection: 'row', gap: 11, paddingVertical: 17, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  listAvatar: { width: 69, height: 69, borderRadius: 35, backgroundColor: colors.lavender, justifyContent: 'center', alignItems: 'center' },
  listBody: { flex: 1, minWidth: 0, justifyContent: 'center' },
  listTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  listName: { fontSize: 18, color: colors.ink, fontWeight: '900', flexShrink: 1 },
  listPercent: { fontSize: 13, fontWeight: '800', color: colors.purpleDark },
  progressTrack: { height: 6, marginTop: 9, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  listMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 9 },
  rideBadge: { backgroundColor: colors.lavender, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 4 },
  rideText: { fontSize: 10, color: colors.purpleDark, fontWeight: '800' },
  listNumber: { fontSize: 10, color: colors.muted },
});
