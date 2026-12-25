import { accountScreen, type AccountProps } from '../components/AccountScreen';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ActionButton, Chip, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { CachedImage } from '../components/CachedImage';
import { ChevronDown } from '../components/icons';
import { useLocalProfile } from '../hooks/useLocalProfile';
import type { PlayerProfile } from '../rocom';
import { useProfileData } from '../context/AppContext';
import { fetchRanking, RankingPlayer, RankingSnapshot, RankingType } from '../player-rankings';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { readLocalSnapshot, writeLocalSnapshot } from '../local-snapshot';

const RANK_LIMIT = 50;
const rankingSnapshotFile = (uid: string, type: RankingType) => `last-ranking-v1-${uid || 'me'}-${type}.json`;
const isSavedRanking = (type: RankingType) => (value: unknown): value is RankingSnapshot => {
  if (!value || typeof value !== 'object') return false;
  const saved = value as { type?: unknown; items?: unknown; current?: unknown };
  return saved.type === type && Array.isArray(saved.items) && (saved.current === null || typeof saved.current === 'object');
};

export default accountScreen(PlayerCardScreen);

function PlayerCardScreen({ uid }: AccountProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { lookupProfile } = useProfileData();
  const { profile, loading, error } = useLocalProfile();
  const params = useLocalSearchParams<{ uid?: string }>();
  const [draft, setDraft] = useState(typeof params.uid === 'string' ? params.uid : '');
  const [queried, setQueried] = useState<PlayerProfile | null>(null);
  const [cardExpanded, setCardExpanded] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [tab, setTab] = useState<RankingType>('glass');
  const [snapshot, setSnapshot] = useState<RankingSnapshot | null>(null);
  const [rankBusy, setRankBusy] = useState(false);
  const [rankError, setRankError] = useState('');

  const card: PlayerProfile | null = queried ?? (profile && {
    ...profile,
    avatarUrl: profile.avatarId ? `https://wegame.shallow.ink/api/v1/resources/wiki/assets/profile/avatar/${profile.avatarId}.png` : undefined,
    fetchedAt: profile.capturedAt * 1000,
  });

  const loadRanking = useCallback(async (type: RankingType) => {
    setRankBusy(true);
    setRankError('');
    try {
      const next = await fetchRanking(type, uid, RANK_LIMIT);
      setSnapshot(next);
      void writeLocalSnapshot(rankingSnapshotFile(uid, type), next);
    } catch (error) {
      setSnapshot(null);
      setRankError(error instanceof Error ? `排行榜加载失败：${error.message}` : '排行榜加载失败。');
    } finally {
      setRankBusy(false);
    }
  }, [uid]);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      void (async () => {
        // 先铺上一次的榜单，再在后台刷新（stale-while-revalidate）。
        if (uid) {
          const saved = await readLocalSnapshot(rankingSnapshotFile(uid, tab), isSavedRanking(tab));
          if (alive && saved) setSnapshot(saved.data);
        }
        if (alive) await loadRanking(tab);
      })().catch(() => undefined);
    }, 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [loadRanking, tab, uid]);

  const submitLookup = async () => {
    const target = draft.trim();
    if (!target || lookupBusy) return;
    setLookupBusy(true);
    setLookupError('');
    try {
      setQueried(await lookupProfile(target));
      setCardExpanded(true);
    } catch (error) {
      setQueried(null);
      setLookupError(error instanceof Error ? error.message : '没有查到这个玩家。');
    } finally {
      setLookupBusy(false);
    }
  };

  const rankValue = (player: RankingPlayer) => tab === 'glass' ? player.glass : player.shining;

  return (
    <Page>
      <PageHeader title="玩家名片" back />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
          <View style={styles.searchRow}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="输入玩家 UID"
              placeholderTextColor={colors.subtle}
              keyboardType="number-pad"
              returnKeyType="search"
              style={styles.input}
              accessibilityLabel="玩家 UID"
              onSubmitEditing={() => void submitLookup()}
            />
            <ActionButton title={lookupBusy ? '查询中…' : '查看'} compact disabled={!draft.trim() || lookupBusy} onPress={() => void submitLookup()} />
            {queried ? <ActionButton title="看自己" compact tone="quiet" onPress={() => { setQueried(null); setDraft(''); setLookupError(''); setCardExpanded(false); }} /> : null}
          </View>
          {lookupError ? <Text accessibilityRole="alert" style={styles.error}>{lookupError}</Text> : null}

          <Panel style={styles.cardPanel}>
            <SectionTitle
              title={queried ? '查询结果' : '本地名片'}
              detail={card || uid ? `UID ${card?.uid ?? uid}` : undefined}
              action={card ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={cardExpanded ? '收起名片' : '展开名片'}
                  accessibilityState={{ expanded: cardExpanded }}
                  hitSlop={10}
                  onPress={() => setCardExpanded((value) => !value)}
                  style={({ pressed }) => [styles.headerChevron, pressed && styles.headerChevronPressed]}>
                  <View style={cardExpanded ? styles.chevronOpen : undefined}>
                    <ChevronDown size={16} color={colors.muted} />
                  </View>
                </Pressable>
              ) : undefined}
            />
            {card ? (
              cardExpanded ? (
                <>
                  <View style={styles.cardSummary}>
                    <View style={[styles.avatar, styles.avatarFallback]}>
                      <Text style={styles.avatarText}>{(card.name || '?').slice(0, 1)}</Text>
                      {card.avatarUrl ? <CachedImage source={{ uri: card.avatarUrl }} style={styles.avatarImage} /> : null}
                    </View>
                    <View style={styles.cardIdentity}>
                      <Text style={styles.cardName} numberOfLines={1}>{card.name || '未命名玩家'}</Text>
                      <Text style={styles.cardMeta} numberOfLines={1}>{[card.level ? `等级 ${card.level}` : '', card.worldLevel ? `世界等级 ${card.worldLevel}` : '', card.online ? '在线' : ''].filter(Boolean).join(' · ') || '资料有限'}</Text>
                    </View>
                  </View>
                  <View style={styles.statRow}>
                    {[
                      { label: '异色收集', value: card.shiningCount },
                      { label: '炫彩收集', value: card.glassCount },
                      { label: '图鉴', value: card.handbookCount === undefined ? undefined : `${card.handbookCount}${card.handbookTotal ? `/${card.handbookTotal}` : ''}` },
                    ].map((item) => (
                      <View key={item.label} style={styles.statCell}>
                        <Text style={styles.statValue}>{item.value === undefined ? '—' : item.value}</Text>
                        <Text style={styles.statLabel}>{item.label}</Text>
                      </View>
                    ))}
                  </View>
                  {card.notice ? <Text style={styles.notice}>{card.notice}</Text> : null}
                </>
              ) : null
            ) : (
              <Text style={styles.placeholder}>{loading ? '正在读取名片…' : error || '在「我的」导入档案，或在上方输入 UID 在线查询。'}</Text>
            )}
          </Panel>

          <Panel style={styles.rankPanel}>
            <SectionTitle title="收集排行榜" detail={snapshot?.total ? `共 ${snapshot.total} 人` : undefined} />
            <View style={styles.rankTabs}>
              <Chip label="炫彩榜" selected={tab === 'glass'} onPress={() => setTab('glass')} />
              <Chip label="异色榜" selected={tab === 'shining'} onPress={() => setTab('shining')} />
              {snapshot?.current ? <Text style={styles.myRank}>我的排名 #{snapshot.current.rank}</Text> : uid && !rankBusy ? <Text style={styles.myRankMuted}>未上榜</Text> : null}
            </View>

            {rankBusy ? <View style={styles.rankLoading}><ActivityIndicator color={colors.primary} /><Text style={styles.rankLoadingText}>加载中…</Text></View> : null}
            {rankError ? <Pressable accessibilityRole="button" onPress={() => void loadRanking(tab)}><Text style={styles.error}>{rankError}（点击重试）</Text></Pressable> : null}
            {!rankBusy && !rankError ? (
              <View style={styles.rankList}>
                {(snapshot?.items ?? []).map((player) => {
                  const mine = Boolean(snapshot?.current && player.rank === snapshot.current!.rank && player.name === snapshot.current!.name);
                  return (
                    <View key={`${player.rank}-${player.name}`} style={[styles.rankRow, mine && styles.rankRowMine]}>
                      <Text style={[styles.rankNo, player.rank <= 3 && styles.rankNoTop]}>{player.rank}</Text>
                      <View style={styles.rankAvatar}>
                        <Text style={styles.rankAvatarText}>{(player.name || '?').slice(0, 1)}</Text>
                        {player.avatarUrl ? <CachedImage source={{ uri: player.avatarUrl }} style={styles.rankAvatarImage} /> : null}
                      </View>
                      <View style={styles.rankText}>
                        <Text style={styles.rankName} numberOfLines={1}>{player.name}</Text>
                        {player.signature ? <Text style={styles.rankSignature} numberOfLines={1}>{player.signature}</Text> : null}
                      </View>
                      <Text style={styles.rankCount}>{rankValue(player)}</Text>
                    </View>
                  );
                })}
                {!snapshot?.items.length ? <Text style={styles.placeholder}>暂无排行数据。</Text> : null}
              </View>
            ) : null}
          </Panel>
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 4, gap: 8 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, height: 42, borderRadius: radius.md, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line, paddingHorizontal: 12, color: t.colors.ink, fontSize: font.body },
  error: { color: t.colors.red, fontSize: font.label, lineHeight: 17 },
  cardPanel: { padding: 12, backgroundColor: t.colors.primaryPale, borderColor: t.colors.primaryBorder },
  cardSummary: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  avatar: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: t.colors.surfaceMuted },
  avatarFallback: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.md },
  avatarText: { color: t.colors.muted, fontSize: font.title, fontWeight: '900' },
  cardIdentity: { flex: 1, gap: 3 },
  cardName: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  cardMeta: { color: t.colors.muted, fontSize: font.caption },
  headerChevron: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surfaceMuted },
  headerChevronPressed: { opacity: 0.7 },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  statRow: { flexDirection: 'row', marginTop: 10, backgroundColor: t.colors.card, borderRadius: radius.md, paddingVertical: 8 },
  statCell: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { color: t.colors.muted, fontSize: font.caption },
  notice: { color: t.colors.muted, fontSize: font.caption, lineHeight: 16, marginTop: 6 },
  placeholder: { color: t.colors.muted, fontSize: font.label, lineHeight: 19, paddingVertical: 8 },
  rankPanel: { padding: 11 },
  rankTabs: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 4 },
  myRank: { marginLeft: 'auto', color: t.colors.primaryDark, fontSize: font.label, fontWeight: '800', fontVariant: ['tabular-nums'] },
  myRankMuted: { marginLeft: 'auto', color: t.colors.subtle, fontSize: font.caption },
  rankLoading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 18, justifyContent: 'center' },
  rankLoadingText: { color: t.colors.muted, fontSize: font.label },
  rankList: { marginTop: 4 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.line },
  rankRowMine: { backgroundColor: t.colors.primaryPale, borderRadius: radius.sm, paddingHorizontal: 6 },
  rankNo: { width: 26, color: t.colors.muted, fontSize: font.label, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rankNoTop: { color: t.colors.primaryDark, fontSize: font.body },
  rankAvatar: { width: 30, height: 30, borderRadius: radius.xs, overflow: 'hidden', backgroundColor: t.colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  rankAvatarImage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  rankAvatarText: { color: t.colors.muted, fontSize: font.meta, fontWeight: '800' },
  rankText: { flex: 1, gap: 2 },
  rankName: { color: t.colors.ink, fontSize: font.label, fontWeight: '800' },
  rankSignature: { color: t.colors.subtle, fontSize: font.caption },
  rankCount: { color: t.colors.primaryDark, fontSize: font.body, fontWeight: '900', fontVariant: ['tabular-nums'] },
});
