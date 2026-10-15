import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAccount, useCollectionData, useHomeData } from '../context/AppContext';
import { CollectionKind } from '../rocom';
import { Page, PageHeader, Panel } from '../components/ui';
import { colors } from '../theme';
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
  const { kind: kindParam } = useLocalSearchParams<{ kind?: string }>();
  const kind = getKind(kindParam);
  const { loggedIn } = useAccount();
  const { uid } = useHomeData();
  const { collection, collectionKind, collectionBusy, collectionError, loadCollection } = useCollectionData();

  useEffect(() => {
    if (loggedIn && uid) void loadCollection(kind);
  }, [kind, loadCollection, loggedIn, uid]);

  const rows = useMemo(() => collectionKind === kind ? collection : [], [collection, collectionKind, kind]);

  return (
    <Page>
      <PageHeader title={titles[kind]} back />
      {!loggedIn ? (
        <Panel style={styles.statePanel}>
          <Image source={icons[kind]} style={styles.stateIcon} resizeMode="contain" />
          <Text style={styles.stateTitle}>登录后查看收集详情</Text>
          <Text style={styles.stateMessage}>请在账号设置中完成游戏登录。</Text>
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
            <View style={styles.headingText}><Text style={styles.headingTitle}>{titles[kind]}</Text><Text style={styles.headingDetail}>{collectionBusy ? '正在读取…' : `共 ${rows.length.toLocaleString()} 只`}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="刷新收集列表" onPress={() => void loadCollection(kind, true)} disabled={collectionBusy} style={styles.reload}><Text style={styles.reloadText}>刷新</Text></Pressable>
          </View>}
          ListEmptyComponent={collectionBusy ? <View style={styles.state}><ActivityIndicator color={colors.primary} /><Text style={styles.stateMessage}>正在读取收集数据…</Text></View> : collectionError ? <View style={styles.state}><Text style={styles.error}>{collectionError}</Text><Pressable accessibilityRole="button" onPress={() => void loadCollection(kind, true)} style={styles.backAction}><Text style={styles.backActionText}>重试</Text></Pressable></View> : <View style={styles.state}><Text style={styles.stateTitle}>{kind === 'missing' ? '暂无未收集精灵' : '暂无记录'}</Text><Text style={styles.stateMessage}>{kind === 'missing' ? '当前图鉴已经全部收集。' : '上游暂未返回该分类数据。'}</Text></View>}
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

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: 11, paddingBottom: 20 },
  column: { gap: 10 },
  listHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.lineSoft, padding: 12, marginBottom: 10 },
  headingIcon: { width: 43, height: 43, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  headingIconImage: { width: 32, height: 32 },
  headingText: { flex: 1, marginLeft: 10 },
  headingTitle: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  headingDetail: { color: colors.muted, fontSize: 11, marginTop: 3 },
  reload: { minHeight: 32, paddingHorizontal: 11, borderRadius: 10, backgroundColor: colors.primaryPale, justifyContent: 'center' },
  reloadText: { color: colors.primaryDark, fontSize: 11, fontWeight: '800' },
  petCard: { flex: 1, minWidth: 0, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.lineSoft, padding: 9, alignItems: 'center' },
  petImageBox: { width: '100%', aspectRatio: 1.2, borderRadius: 11, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  petImage: { width: '84%', height: '84%' },
  fallbackImage: { width: 35, height: 35, opacity: 0.7 },
  petName: { color: colors.ink, fontSize: 12, fontWeight: '800', textAlign: 'center', marginTop: 8, minHeight: 30 },
  petLevel: { color: colors.muted, fontSize: 10, marginTop: 2 },
  statePanel: { marginHorizontal: 11, marginTop: 8, alignItems: 'center', paddingVertical: 30 },
  stateIcon: { width: 58, height: 58, marginBottom: 10 },
  state: { alignItems: 'center', paddingVertical: 42, paddingHorizontal: 25 },
  stateTitle: { color: colors.ink, fontSize: 15, fontWeight: '900', textAlign: 'center' },
  stateMessage: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 7, lineHeight: 18 },
  backAction: { marginTop: 15, minHeight: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  backActionText: { color: colors.primaryDark, fontSize: 12, fontWeight: '800' },
  error: { color: colors.red, fontSize: 12, textAlign: 'center', lineHeight: 18 },
});
