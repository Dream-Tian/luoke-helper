import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ActionButton, AppTabBar, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { useHomeData } from '../context/AppContext';
import { HomeSceneItem, HomeSceneItemKind, HomeSceneSnapshot } from '../home-scene';
import { HomeSceneMap, ScenePortrait, sceneKindLabels } from '../components/HomeSceneMap';
import { colors } from '../theme';
import { Skeleton } from '../components/motion';

const kinds: HomeSceneItemKind[] = ['pet', 'furniture', 'egg'];
const positionText = (item: HomeSceneItem) => item.position
  ? `X ${Number(item.position.x.toFixed(2))} · Y ${Number(item.position.y.toFixed(2))}` : '位置暂未返回';

function updateTime(at: number) {
  const date = new Date(at + 8 * 60 * 60 * 1000);
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

function SceneSkeleton() {
  return <Panel><Skeleton width="38%" height={16} borderRadius={5} /><Skeleton width="100%" height={330} borderRadius={14} style={{ marginTop: 10 }} /></Panel>;
}

function SceneContents({ scene }: { scene: HomeSceneSnapshot }) {
  const [roomChoice, setRoomChoice] = useState<string>();
  const [listKind, setListKind] = useState<HomeSceneItemKind>('pet');
  const [selectedId, setSelectedId] = useState<string>();
  const [activePairId, setActivePairId] = useState<string>();
  const itemsById = useMemo(() => new Map(scene.items.map((item) => [item.id, item])), [scene.items]);
  const defaultRoom = [...scene.rooms].sort((a, b) => scene.items.filter((item) => item.kind === 'pet' && item.roomId === b.id).length - scene.items.filter((item) => item.kind === 'pet' && item.roomId === a.id).length)[0]?.id ?? 'unknown';
  const chosenRoom = roomChoice && (roomChoice === 'unknown' || scene.rooms.some((room) => room.id === roomChoice)) ? roomChoice : defaultRoom;
  const roomItems = scene.items.filter((item) => (item.roomId ?? 'unknown') === chosenRoom);
  const roomIds = new Set(roomItems.map((item) => item.id));
  const pairs = scene.pairs.filter((pair) => roomIds.has(pair.femaleId) || roomIds.has(pair.maleId));
  const selected = selectedId && roomIds.has(selectedId) ? itemsById.get(selectedId) : undefined;
  const roomName = scene.rooms.find((room) => room.id === chosenRoom)?.name ?? '位置未分组';
  const listItems = roomItems.filter((item) => item.kind === listKind);
  const chooseItem = (item: HomeSceneItem) => { setSelectedId(item.id); setActivePairId(undefined); };
  const unknownRoom = scene.items.some((item) => !item.roomId);
  const selectedPartners = selected ? scene.pairs.flatMap((pair) => pair.femaleId === selected.id ? [itemsById.get(pair.maleId)] : pair.maleId === selected.id ? [itemsById.get(pair.femaleId)] : []).filter((item): item is HomeSceneItem => Boolean(item)) : [];

  return (
    <FlatList
      data={listItems}
      keyExtractor={(item) => item.id}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={5}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={<View style={styles.sections}>
        <Panel style={styles.statsPanel}>
          {kinds.map((kind) => <View key={kind} style={styles.stat}><Text style={styles.statValue}>{scene.knownKinds.includes(kind) ? scene.items.filter((item) => item.kind === kind).length : '—'}</Text><Text style={styles.statLabel}>{sceneKindLabels[kind]}</Text></View>)}
          <View style={styles.stat}><Text style={styles.statValue}>{scene.pairsKnown ? scene.pairs.length : '—'}</Text><Text style={styles.statLabel}>配对</Text></View>
        </Panel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roomTabs}>
          {[...scene.rooms, ...(unknownRoom || !scene.rooms.length ? [{ id: 'unknown', name: '位置未分组' }] : [])].map((room) => <Pressable key={room.id} accessibilityRole="button" accessibilityState={{ selected: chosenRoom === room.id }} onPress={() => { setRoomChoice(room.id); setSelectedId(undefined); setActivePairId(undefined); }} style={[styles.roomTab, chosenRoom === room.id && styles.roomTabSelected]}><Text style={[styles.roomText, chosenRoom === room.id && styles.roomTextSelected]}>{room.name}</Text></Pressable>)}
        </ScrollView>
        <Panel>
          <SectionTitle title={roomName} detail={`${roomItems.length} 个对象`} />
          <HomeSceneMap key={chosenRoom} items={roomItems} pairs={pairs} selectedId={selected?.id} activePairId={activePairId} onSelect={chooseItem} />
          {selected ? <View style={styles.selectedCard}>
            <View style={styles.selectedHeading}><ScenePortrait item={selected} size={40} /><View style={styles.copy}><Text style={styles.name}>{selected.name}</Text><Text style={styles.meta}>{[sceneKindLabels[selected.kind], selected.variant, selected.voiceDb !== undefined ? `声音 ${selected.voiceDb} dB` : undefined].filter(Boolean).join(' · ')}</Text></View></View>
            <Text style={styles.meta}>{positionText(selected)}</Text>
            {selectedPartners.length ? <Text style={styles.partnerText}>配对精灵 · {[...new Set(selectedPartners.map((item) => item.name))].join('、')}</Text> : null}
          </View> : <Text style={styles.mapHint}>点选精灵或下方配对，查看对应关系。</Text>}
        </Panel>
        <Panel>
          <SectionTitle title="当前配对" detail={scene.pairsKnown ? `${pairs.length} 条关系` : '暂未返回'} />
          {pairs.length ? <View style={styles.pairs}>
            {pairs.map((pair) => {
              const female = itemsById.get(pair.femaleId)!;
              const male = itemsById.get(pair.maleId)!;
              return <Pressable key={pair.id} accessibilityRole="button" accessibilityLabel={`查看配对，雌性${female.name}与雄性${male.name}`} accessibilityState={{ selected: activePairId === pair.id }} onPress={() => { setSelectedId(female.id); setActivePairId(pair.id); }} style={[styles.pairCard, activePairId === pair.id && styles.pairCardSelected]}>
                <View style={styles.pairPet}><ScenePortrait item={female} size={31} /><View style={styles.copy}><Text style={styles.pairName} numberOfLines={1}>{female.name}</Text><Text style={styles.femaleLabel}>雌性</Text></View></View>
                <Text style={styles.pairLink}>┄</Text>
                <View style={styles.pairPet}><ScenePortrait item={male} size={31} /><View style={styles.copy}><Text style={styles.pairName} numberOfLines={1}>{male.name}</Text><Text style={styles.maleLabel}>雄性</Text></View></View>
              </Pressable>;
            })}
          </View> : <Text style={styles.empty}>{scene.pairsKnown ? '本房间暂未发现配对记录。' : '本次查询没有返回配对信息。'}</Text>}
          <Text style={styles.meta}>连线显示当前场景配对，蛋的亲本以游戏实际记录为准。</Text>
        </Panel>
        {scene.notices.length || scene.unresolvedPairCount || scene.unpositionedCount ? <Panel>
          {scene.notices.map((notice) => <Text key={notice} style={styles.notice}>{notice}</Text>)}
          {scene.unresolvedPairCount ? <Text style={styles.notice}>{scene.unresolvedPairCount} 条配对尚未关联到场景精灵。</Text> : null}
          {scene.unpositionedCount ? <Text style={styles.notice}>{scene.unpositionedCount} 个对象暂未返回坐标，仍可在列表查看。</Text> : null}
        </Panel> : null}
        <View style={styles.objectsHeading}><SectionTitle title="房间对象" detail={`${listItems.length} 个`} />
          <View style={styles.filters}>{kinds.map((kind) => <Pressable key={kind} accessibilityRole="button" accessibilityState={{ selected: listKind === kind }} onPress={() => setListKind(kind)} style={[styles.filter, listKind === kind && styles.filterSelected]}><Text style={[styles.filterText, listKind === kind && styles.filterTextSelected]}>{sceneKindLabels[kind]} {scene.knownKinds.includes(kind) ? roomItems.filter((item) => item.kind === kind).length : '—'}</Text></Pressable>)}</View>
        </View>
      </View>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`查看${item.name}`} accessibilityState={{ selected: selected?.id === item.id }} onPress={() => chooseItem(item)} style={[styles.itemRow, selected?.id === item.id && styles.itemRowSelected]}>
        <View style={styles.itemPortrait}><ScenePortrait item={item} size={34} /></View><View style={styles.copy}><Text style={styles.name}>{item.name}</Text><Text style={styles.meta}>{item.kind === 'pet' ? item.variant || '家园精灵' : item.position ? '已定位' : '位置暂未返回'}</Text></View><Text style={styles.chevron}>›</Text>
      </Pressable>}
      ListEmptyComponent={<Text style={styles.empty}>{scene.knownKinds.includes(listKind) ? `本房间没有${sceneKindLabels[listKind]}。` : `本次查询暂未返回${sceneKindLabels[listKind]}信息。`}</Text>}
      ListFooterComponent={<Text style={styles.update}>北京时间 {updateTime(scene.fetchedAt)} 更新 · 可手动刷新</Text>}
    />
  );
}

export default function HomeSceneScreen() {
  const { ready, uid, homeAllowed, scene, sceneBusy, sceneError, refreshScene } = useHomeData();
  useFocusEffect(useCallback(() => {
    if (ready && homeAllowed && uid) void refreshScene();
  }, [ready, homeAllowed, uid, refreshScene]));
  const availableScene = homeAllowed && scene?.uid === uid ? scene : null;
  return (
    <Page>
      <PageHeader title="家园场景详情" back />
      <View style={styles.topPanel}><Panel>
        <View style={styles.heading}><View style={styles.copy}><Text style={styles.title}>{availableScene?.homeName || '布局与配对'}</Text><Text style={styles.meta}>{uid ? `UID ${uid}` : '先在“我的”页面绑定游戏 UID'}</Text></View>
          {uid && homeAllowed ? <ActionButton title={sceneBusy ? '查询中…' : '刷新'} onPress={() => void refreshScene(true)} disabled={sceneBusy || !ready} tone="soft" compact /> : null}
        </View>
        {sceneError && homeAllowed ? <Text accessibilityRole="alert" style={styles.error}>{availableScene ? '刷新失败，仍显示上次结果。' : ''}{sceneError}</Text> : null}
      </Panel></View>
      {!uid ? <View style={styles.topPanel}><Panel><Text style={styles.empty}>绑定 UID 后，查看家园布局与配对。</Text><ActionButton title="去绑定 UID" onPress={() => router.push('/(tabs)/mine')} /></Panel></View>
        : !homeAllowed ? <View style={styles.topPanel}><Panel><Text style={styles.empty}>在家园信息页开启查询后，即可查看场景详情。</Text><ActionButton title="打开家园信息" onPress={() => router.push('/home')} /></Panel></View>
          : availableScene ? <SceneContents key={availableScene.uid} scene={availableScene} />
            : sceneBusy ? <View style={styles.topPanel}><SceneSkeleton /></View>
              : <View style={styles.topPanel}><Panel><Text style={styles.empty}>查询家园中的精灵、家具、配对和蛋。</Text><ActionButton title={sceneError ? '重试' : '查询家园场景'} onPress={() => void refreshScene(true)} disabled={!ready} /></Panel></View>}
      <View style={styles.bottomSpacer} />
      <AppTabBar />
    </Page>
  );
}

const styles = StyleSheet.create({
  topPanel: { paddingHorizontal: 11, paddingBottom: 10, paddingTop: 2 },
  listContent: { paddingHorizontal: 11, paddingBottom: 14 },
  sections: { gap: 10, marginBottom: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  copy: { flex: 1, gap: 3, minWidth: 0 },
  title: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  meta: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  error: { color: colors.red, fontSize: 11, lineHeight: 18, marginTop: 10 },
  empty: { color: colors.muted, fontSize: 12, lineHeight: 20, paddingVertical: 12 },
  statsPanel: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 12 },
  stat: { alignItems: 'center', flex: 1, gap: 3 },
  statValue: { color: colors.primaryDark, fontSize: 21, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  roomTabs: { flexDirection: 'row', gap: 7 },
  roomTab: { borderRadius: 11, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 14, paddingVertical: 10 },
  roomTabSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
  roomText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  roomTextSelected: { color: colors.primaryDark },
  selectedCard: { marginTop: 10, backgroundColor: colors.primaryPale, borderRadius: 11, padding: 10, gap: 6 },
  selectedHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  partnerText: { color: colors.primaryDark, fontSize: 11, lineHeight: 18 },
  mapHint: { color: colors.subtle, fontSize: 10, lineHeight: 16, marginTop: 9 },
  pairs: { gap: 7, marginTop: 12, marginBottom: 8 },
  pairCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 11, padding: 9, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 8 },
  pairCardSelected: { backgroundColor: colors.roseSoft, borderColor: colors.roseBorder },
  pairPet: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  pairName: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  pairLink: { color: colors.rose, fontSize: 24 },
  femaleLabel: { color: colors.rose, fontSize: 10 },
  maleLabel: { color: colors.primaryDark, fontSize: 10 },
  notice: { color: colors.goldDark, fontSize: 11, lineHeight: 18 },
  objectsHeading: { gap: 10, paddingTop: 3, paddingHorizontal: 3 },
  filters: { flexDirection: 'row', gap: 8 },
  filter: { borderRadius: 9, backgroundColor: colors.surfaceMuted, paddingHorizontal: 13, paddingVertical: 9 },
  filterSelected: { backgroundColor: colors.primarySoft },
  filterText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  filterTextSelected: { color: colors.primaryDark },
  itemRow: { borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', padding: 10, gap: 9, marginBottom: 7 },
  itemRowSelected: { backgroundColor: colors.primaryPale, borderColor: colors.primaryBorder },
  itemPortrait: { width: 40, height: 40, borderRadius: 9, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  chevron: { color: colors.subtle, fontSize: 23 },
  update: { color: colors.subtle, fontSize: 10, textAlign: 'center', paddingTop: 12 },
  bottomSpacer: { flexGrow: 1, flexBasis: 0 },
});
