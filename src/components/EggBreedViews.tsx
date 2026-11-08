import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EggPartner } from '../rocom';
import { font, radius, Theme, useThemedStyles } from '../theme';
import { CachedImage } from './CachedImage';

function PartnerImage({ item, size }: { item: EggPartner; size: number }) {
  const styles = useThemedStyles(makeStyles);
  const [failed, setFailed] = useState<string>();
  return item.image && failed !== item.image
    ? <CachedImage source={{ uri: item.image }} style={{ width: size, height: size }} onError={() => setFailed(item.image)} accessibilityLabel={item.name} />
    : <Text style={styles.fallback}>✦</Text>;
}

export function EggBreedCard({ item, width }: { item: EggPartner; width: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.card, { width }]}>
      <View style={styles.artwork}><PartnerImage item={item} size={Math.max(50, width * 0.58)} /></View>
      <View style={styles.nameBar}>
        <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
        {item.formLabel ? <Text style={styles.form} numberOfLines={1}>{item.formLabel}</Text> : null}
      </View>
      <View style={styles.meta}>
        {item.isTarget ? <Text style={styles.targetBadge}>目标精灵</Text> : null}
        {item.hasShiningProbability ? <Text style={styles.shinyBadge}>异色</Text> : null}
        <Text style={styles.groupText} numberOfLines={2}>共享：{item.sharedGroups.join(' / ')}</Text>
      </View>
    </View>
  );
}

export function EggBreedRow({ item }: { item: EggPartner }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row}>
      <View style={styles.rowAvatar}><PartnerImage item={item} size={58} /></View>
      <View style={styles.rowBody}>
        <View style={styles.rowTitle}>
          <Text style={styles.rowName} numberOfLines={2}>{item.name}</Text>
          {item.isTarget ? <Text style={styles.targetBadge}>目标</Text> : null}
        </View>
        {item.formLabel ? <Text style={styles.form}>{item.formLabel}</Text> : null}
        {item.hasShiningProbability ? <Text style={styles.shinyBadge}>可出异色</Text> : null}
        <Text style={styles.groupText}>共享蛋组：{item.sharedGroups.join(' / ')}</Text>
      </View>
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  fallback: { fontSize: 20, color: t.colors.green },
  card: { borderWidth: 1, borderColor: t.colors.cardGlassBorder, borderRadius: radius.md, backgroundColor: t.colors.cardGlass, overflow: 'hidden' },
  artwork: { height: 74, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.mint },
  nameBar: { minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 5, backgroundColor: t.colors.cardGlass, borderTopWidth: 1, borderTopColor: t.colors.lineSoft },
  name: { color: t.colors.ink, fontSize: font.label, fontWeight: '900', textAlign: 'center' },
  form: { color: t.colors.muted, fontSize: font.caption, textAlign: 'center', marginTop: 1 },
  meta: { minHeight: 32, paddingHorizontal: 6, paddingVertical: 5, gap: 3 },
  targetBadge: { alignSelf: 'flex-start', color: t.colors.greenDark, backgroundColor: t.colors.mint, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2, fontSize: font.caption, fontWeight: '800' },
  shinyBadge: { alignSelf: 'flex-start', color: t.colors.goldDark, backgroundColor: t.colors.cream, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2, fontSize: font.caption, fontWeight: '800' },
  groupText: { color: t.colors.muted, fontSize: font.caption, lineHeight: 14 },
  row: { flex: 1, flexDirection: 'row', gap: 9, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.line },
  rowAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: t.colors.mint, justifyContent: 'center', alignItems: 'center' },
  rowBody: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rowName: { fontSize: font.subtitle, color: t.colors.ink, fontWeight: '900', flexShrink: 1 },
});
