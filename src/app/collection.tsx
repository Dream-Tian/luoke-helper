import React, { useMemo } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Page, PageHeader, Panel } from '../components/ui';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { CachedImage } from '../components/CachedImage';
import { HANDBOOK_TOTAL, LocalCollectionKind, LocalProfile, localCollectionRows } from '../local-profile';
import { formatProfileTime, useLocalProfile } from '../hooks/useLocalProfile';

const titles: Record<LocalCollectionKind, string> = {
  handbook: '精灵图鉴',
  missing: '未收集图鉴',
  shining: '异色精灵',
  glass: '炫彩精灵',
};

const icons: Record<LocalCollectionKind, ReturnType<typeof require>> = {
  handbook: require('../../assets/collection/handbook.png'),
  missing: require('../../assets/collection/handbook.png'),
  shining: require('../../assets/collection/shining.png'),
  glass: require('../../assets/collection/glass.png'),
};

function getKind(value: string | string[] | undefined): LocalCollectionKind {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate === 'handbook' || candidate === 'shining' || candidate === 'glass' || candidate === 'missing' ? candidate : 'handbook';
}

function detailLabel(profile: LocalProfile, kind: LocalCollectionKind, rows: number): string {
  if (kind === 'handbook') return `已收集 ${profile.handbookCount ?? profile.handbookNos?.length ?? 0} / ${HANDBOOK_TOTAL}`;
  if (kind === 'missing') return `未收集 ${rows} 条形态记录`;
  return `共 ${rows} 只`;
}

export default function CollectionScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { kind: kindParam } = useLocalSearchParams<{ kind?: string }>();
  const kind = getKind(kindParam);
  const { profile, uid, loading, error } = useLocalProfile();

  const rows = useMemo(() => profile ? localCollectionRows(profile, kind) : [], [profile, kind]);
  const detailMissing = profile ? (kind === 'handbook' || kind === 'missing' ? profile.handbookNos === undefined : profile.pets === undefined) : false;

  if (loading && !profile) {
    return (
      <Page>
        <PageHeader title={titles[kind]} back />
        <Panel style={styles.statePanel}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.stateMessage}>正在读取本地档案…</Text>
        </Panel>
      </Page>
    );
  }

  if (error || !profile) {
    return (
      <Page>
        <PageHeader title={titles[kind]} back />
        <Panel style={styles.statePanel}>
          <Image source={icons[kind]} style={styles.stateIcon} resizeMode="contain" />
          <Text style={styles.stateTitle}>{error ? '无法读取本地档案' : '还没有本地档案'}</Text>
          <Text style={styles.stateMessage}>{error || '在「我的」页面更新档案后，就能在这里查看图鉴和收集明细。'}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push(uid ? '/profile-snapshot' : '/accounts')} style={styles.backAction}>
            <Text style={styles.backActionText}>{uid ? '去更新档案' : '添加账号'}</Text>
          </Pressable>
        </Panel>
      </Page>
    );
  }

  if (detailMissing) {
    return (
      <Page>
        <PageHeader title={titles[kind]} back />
        <Panel style={styles.statePanel}>
          <Image source={icons[kind]} style={styles.stateIcon} resizeMode="contain" />
          <Text style={styles.stateTitle}>这份本地档案没有收集明细</Text>
          <Text style={styles.stateMessage}>当前只记录了总数。重新导入包含角色资料和精灵列表的文件，就能查看完整明细。</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/profile-snapshot')} style={styles.backAction}>
            <Text style={styles.backActionText}>去更新档案</Text>
          </Pressable>
        </Panel>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader title={titles[kind]} back />
      <FlatList
        data={rows}
        keyExtractor={(item) => item.key}
        contentContainerStyle={styles.listContent}
        numColumns={2}
        columnWrapperStyle={styles.column}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={<View style={styles.listHeader}>
          <View style={styles.headingIcon}><Image source={icons[kind]} style={styles.headingIconImage} resizeMode="contain" /></View>
          <View style={styles.headingText}>
            <Text style={styles.headingTitle}>{titles[kind]}</Text>
            <Text style={styles.headingDetail}>{detailLabel(profile, kind, rows.length)}</Text>
            <Text style={styles.headingDetail}>
              明细记录时间 {formatProfileTime(kind === 'handbook' || kind === 'missing'
                ? (profile.handbookCapturedAt ?? profile.capturedAt)
                : (profile.petsCapturedAt ?? profile.capturedAt))} · UID {profile.uid}
            </Text>
          </View>
        </View>}
        ListEmptyComponent={<View style={styles.state}>
          <Text style={styles.stateTitle}>{kind === 'missing' ? '图鉴已经全部收集。' : '暂无记录'}</Text>
          <Text style={styles.stateMessage}>{kind === 'missing' ? '当前已收集全部图鉴编号。' : '这份本地档案里没有这一类记录。'}</Text>
        </View>}
        renderItem={({ item }) => <View style={styles.petCard}>
          <View style={styles.petImageBox}>
            {item.image ? <CachedImage source={{ uri: item.image }} style={styles.petImage} /> : <Image source={icons[kind]} style={styles.fallbackImage} resizeMode="contain" />}
            {item.handbookNo ? <Text style={styles.handbookNo}>#{item.handbookNo}</Text> : null}
          </View>
          <Text style={styles.petName} numberOfLines={2}>{item.name}</Text>
          {item.level !== undefined ? <Text style={styles.petLevel}>Lv.{item.level}</Text> : null}
        </View>}
      />
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  listContent: { paddingHorizontal: 12, paddingBottom: 20 },
  column: { gap: 10 },
  listHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: t.colors.primaryPale, borderRadius: radius.md, borderWidth: 1, borderColor: t.colors.line, padding: 12, marginBottom: 10 },
  headingIcon: { width: 43, height: 43, borderRadius: radius.xs, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  headingIconImage: { width: 32, height: 32 },
  headingText: { flex: 1, marginLeft: 10 },
  headingTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  headingDetail: { color: t.colors.muted, fontSize: font.label, marginTop: 3 },
  petCard: { flex: 1, minWidth: 0, backgroundColor: t.colors.cardGlass, borderRadius: radius.md, borderWidth: 1, borderColor: t.colors.line, padding: 9, alignItems: 'center', marginBottom: 10 },
  petImageBox: { width: '100%', aspectRatio: 1.2, borderRadius: radius.sm, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  petImage: { width: '84%', height: '84%' },
  fallbackImage: { width: 35, height: 35, opacity: 0.7 },
  handbookNo: { position: 'absolute', left: 5, top: 5, color: t.colors.muted, fontSize: font.caption, fontWeight: '700', fontVariant: ['tabular-nums'] },
  petName: { color: t.colors.ink, fontSize: font.meta, fontWeight: '800', textAlign: 'center', marginTop: 8, minHeight: 30 },
  petLevel: { color: t.colors.muted, fontSize: font.caption, marginTop: 2 },
  statePanel: { marginHorizontal: 12, marginTop: 8, alignItems: 'center', paddingVertical: 30, gap: 8 },
  stateIcon: { width: 58, height: 58, marginBottom: 10 },
  state: { alignItems: 'center', paddingVertical: 42, paddingHorizontal: 25 },
  stateTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900', textAlign: 'center' },
  stateMessage: { color: t.colors.muted, fontSize: font.meta, textAlign: 'center', marginTop: 7, lineHeight: 18 },
  backAction: { marginTop: 15, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  backActionText: { color: t.colors.primaryDark, fontSize: font.meta, fontWeight: '800' },
});
