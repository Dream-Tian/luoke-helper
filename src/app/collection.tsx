import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAccount, useCollectionData, useHomeData } from '../context/AppContext';
import { CollectionKind } from '../rocom';
import { Page, PageHeader, Panel } from '../components/ui';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { CachedImage } from '../components/CachedImage';

const titles: Record<CollectionKind, string> = {
  missing: '未收集精灵',
  shining: '异色精灵',
  glass: '炫彩精灵',
};

const icons: Record<CollectionKind, ReturnType<typeof require>> = {
  missing: require('../../assets/collection/handbook.png'),
  shining: require('../../assets/collection/shining.png'),
  glass: require('../../assets/collection/glass.png'),
};

function getKind(value: string | string[] | undefined): CollectionKind {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate === 'shining' || candidate === 'glass' || candidate === 'missing' ? candidate : 'missing';
}

export default function CollectionScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { kind: kindParam } = useLocalSearchParams<{ kind?: string }>();
  const kind = getKind(kindParam);
  const { loggedIn } = useAccount();
  const { uid, ready } = useHomeData();
  const { collection, collectionKind, collectionBusy, collectionError, loadCollection } = useCollectionData();

  useEffect(() => {
    if (ready && loggedIn && uid && kind !== 'missing') void loadCollection(kind);
  }, [kind, loadCollection, loggedIn, ready, uid]);

  const rows = useMemo(() => collectionKind === kind ? collection : [], [collection, collectionKind, kind]);

  const gate = !ready ? { title: '正在读取账号信息…', message: '' }
    : kind === 'missing' ? { title: '未收集明细暂不可用', message: '目前只能查看图鉴收集进度，无法判断具体还缺哪些精灵。' }
    : !loggedIn ? { title: '登录后查看收集详情', message: '请在账号设置中完成游戏登录。' }
    : !uid ? { title: '请先绑定游戏 UID', message: '在「我的」页面绑定 UID 后，即可查看收集列表。' } : null;
  const loading = collectionBusy || (collectionKind !== kind && !collectionError);
  return (
    <Page>
      <PageHeader title={titles[kind]} back />
      {gate ? (
        <Panel style={styles.statePanel}>
          <Image source={icons[kind]} style={styles.stateIcon} resizeMode="contain" />
          <Text style={styles.stateTitle}>{gate.title}</Text>
          {!!gate.message && <Text style={styles.stateMessage}>{gate.message}</Text>}
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backAction}><Text style={styles.backActionText}>返回我的页面</Text></Pressable>
        </Panel>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item, index) => `${item.id}-${index}`}
          contentContainerStyle={styles.listContent}
          numColumns={2}
          columnWrapperStyle={styles.column}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={<View style={styles.listHeader}>
            <View style={styles.headingIcon}><Image source={icons[kind]} style={styles.headingIconImage} resizeMode="contain" /></View>
            <View style={styles.headingText}><Text style={styles.headingTitle}>{titles[kind]}</Text><Text style={styles.headingDetail}>{loading ? '正在读取…' : collectionError ? '读取未完成' : `共 ${rows.length.toLocaleString()} 只`}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="刷新收集列表" onPress={() => void loadCollection(kind, true)} disabled={collectionBusy} style={styles.reload}><Text style={styles.reloadText}>刷新</Text></Pressable>
          </View>}
          ListEmptyComponent={loading ? <View style={styles.state}><ActivityIndicator color={colors.primary} /><Text style={styles.stateMessage}>正在读取收集数据…</Text></View> : collectionError ? <View style={styles.state}><Text style={styles.error}>{collectionError}</Text><Pressable accessibilityRole="button" onPress={() => void loadCollection(kind, true)} style={styles.backAction}><Text style={styles.backActionText}>重试</Text></Pressable></View> : <View style={styles.state}><Text style={styles.stateTitle}>暂无记录</Text><Text style={styles.stateMessage}>本次查询没有返回该分类的精灵。</Text></View>}
          renderItem={({ item }) => <View style={styles.petCard}>
            <View style={styles.petImageBox}>{item.image ? <CachedImage source={{ uri: item.image }} style={styles.petImage} /> : <Image source={icons[kind]} style={styles.fallbackImage} resizeMode="contain" />}</View>
            <Text style={styles.petName} numberOfLines={2}>{item.name}</Text>
            {item.level !== undefined ? <Text style={styles.petLevel}>Lv.{item.level}</Text> : null}
          </View>}
        />
      )}
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  listContent: { paddingHorizontal: 12, paddingBottom: 20 },
  column: { gap: 10 },
  listHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: t.colors.cardGlass, borderRadius: radius.md, borderWidth: 1, borderColor: t.colors.cardGlassBorder, padding: 12, marginBottom: 10, ...t.shadows.card },
  headingIcon: { width: 43, height: 43, borderRadius: radius.xs, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  headingIconImage: { width: 32, height: 32 },
  headingText: { flex: 1, marginLeft: 10 },
  headingTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  headingDetail: { color: t.colors.muted, fontSize: font.label, marginTop: 3 },
  reload: { minHeight: 32, paddingHorizontal: 11, borderRadius: radius.sm, backgroundColor: t.colors.primaryPale, justifyContent: 'center' },
  reloadText: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '800' },
  petCard: { flex: 1, minWidth: 0, backgroundColor: t.colors.cardGlass, borderRadius: radius.md, borderWidth: 1, borderColor: t.colors.cardGlassBorder, padding: 9, alignItems: 'center', ...t.shadows.card },
  petImageBox: { width: '100%', aspectRatio: 1.2, borderRadius: radius.sm, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  petImage: { width: '84%', height: '84%' },
  fallbackImage: { width: 35, height: 35, opacity: 0.7 },
  petName: { color: t.colors.ink, fontSize: font.meta, fontWeight: '800', textAlign: 'center', marginTop: 8, minHeight: 30 },
  petLevel: { color: t.colors.muted, fontSize: font.caption, marginTop: 2 },
  statePanel: { marginHorizontal: 12, marginTop: 8, alignItems: 'center', paddingVertical: 30 },
  stateIcon: { width: 58, height: 58, marginBottom: 10 },
  state: { alignItems: 'center', paddingVertical: 42, paddingHorizontal: 25 },
  stateTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900', textAlign: 'center' },
  stateMessage: { color: t.colors.muted, fontSize: font.meta, textAlign: 'center', marginTop: 7, lineHeight: 18 },
  backAction: { marginTop: 15, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  backActionText: { color: t.colors.primaryDark, fontSize: font.meta, fontWeight: '800' },
  error: { color: t.colors.red, fontSize: font.meta, textAlign: 'center', lineHeight: 18 },
});
