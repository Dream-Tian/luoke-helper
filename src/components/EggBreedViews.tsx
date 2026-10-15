import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EggPartner } from '../rocom';
import { colors } from '../theme';
import { CachedImage } from './CachedImage';

function PartnerImage({ item, size }: { item: EggPartner; size: number }) {
  const [failed, setFailed] = useState<string>();
  return item.image && failed !== item.image
    ? <CachedImage source={{ uri: item.image }} style={{ width: size, height: size }} onError={() => setFailed(item.image)} accessibilityLabel={item.name} />
    : <Text style={styles.fallback}>✦</Text>;
}

export function EggBreedCard({ item, width }: { item: EggPartner; width: number }) {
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

const styles = StyleSheet.create({
  fallback: { fontSize: 20, color: colors.green },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.card, overflow: 'hidden' },
  artwork: { height: 70, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  nameBar: { minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 4, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  name: { color: colors.ink, fontSize: 10, fontWeight: '900', textAlign: 'center' },
  form: { color: colors.muted, fontSize: 8, textAlign: 'center', marginTop: 1 },
  meta: { minHeight: 31, paddingHorizontal: 5, paddingVertical: 4, gap: 3 },
  targetBadge: { alignSelf: 'flex-start', color: colors.greenDark, backgroundColor: colors.mint, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1, fontSize: 8, fontWeight: '800' },
  shinyBadge: { alignSelf: 'flex-start', color: colors.goldDark, backgroundColor: colors.cream, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1, fontSize: 8, fontWeight: '800' },
  groupText: { color: colors.muted, fontSize: 8, lineHeight: 11 },
  row: { flex: 1, flexDirection: 'row', gap: 8, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.mint, justifyContent: 'center', alignItems: 'center' },
  rowBody: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rowName: { fontSize: 14, color: colors.ink, fontWeight: '900', flexShrink: 1 },
});
