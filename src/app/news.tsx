import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CollectionTabs } from '../components/CollectionHeader';
import { Page, PageHeader, Panel } from '../components/ui';
import { CachedImage } from '../components/CachedImage';
import { useNewsData } from '../context/AppContext';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { EntranceView, Skeleton, beginEntrance } from '../components/motion';
import {
  activityState, activityStateLabel, formatCountdown, formatDateTime, formatRelativeTime,
  type ActivityItem, type ActivityState, type AnnouncementItem,
} from '../news';

type Tab = 'news' | 'activities';

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function ActivityCard({ item, now }: { item: ActivityItem; now: number }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const STATE_TONE: Record<ActivityState, { bg: string; fg: string }> = {
    active: { bg: colors.mint, fg: colors.greenDark },
    upcoming: { bg: colors.primarySoft, fg: colors.primaryDark },
    ended: { bg: colors.surfaceMuted, fg: colors.muted },
    unknown: { bg: colors.surfaceMuted, fg: colors.muted },
  };
  const state = activityState(item.startAt, item.endAt, now);
  const tone = STATE_TONE[state];
  const countdown = state === 'active' && item.endAt !== undefined
    ? { label: '距结束', time: formatCountdown(item.endAt - now) }
    : state === 'upcoming' && item.startAt !== undefined
      ? { label: '距开始', time: formatCountdown(item.startAt - now) }
      : null;
  const pets = item.rewards.filter((reward) => reward.kind === '精灵');
  const others = item.rewards.filter((reward) => reward.kind !== '精灵');

  return (
    <Panel style={styles.activityCard}>
      <View style={styles.activityHead}>
        <Text style={styles.activityName} numberOfLines={1}>{item.name}</Text>
        <View style={[styles.statePill, { backgroundColor: tone.bg }]}>
          <Text style={[styles.stateText, { color: tone.fg }]}>{activityStateLabel(state)}</Text>
        </View>
      </View>
      <Text style={styles.activityTime}>
        {formatDateTime(item.startAt, true) || item.startDate || '时间待定'} ~ {formatDateTime(item.endAt, true) || '待定'}
      </Text>
      {countdown ? (
        <Text style={styles.activityCountdown}>{countdown.label} {countdown.time}</Text>
      ) : null}
      {pets.length ? (
        <View style={styles.rewardRow}>
          {pets.map((reward, index) => (
            <View key={`${reward.name}-${index}`} style={styles.rewardSlot}>
              <View style={styles.rewardImageBox}>
                {reward.image ? <CachedImage source={{ uri: reward.image }} style={styles.rewardImage} /> : <Text style={styles.rewardFallback}>✦</Text>}
              </View>
              <Text style={styles.rewardName} numberOfLines={1}>{reward.name}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {others.length ? (
        <View style={styles.itemChips}>
          {others.map((reward, index) => (
            <View key={`${reward.kind}-${reward.name}-${index}`} style={styles.itemChip}>
              {reward.image ? <CachedImage source={{ uri: reward.image }} style={styles.itemChipImage} /> : null}
              <Text style={styles.itemChipText} numberOfLines={1}>{reward.name}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {!item.rewards.length ? <Text style={styles.activityNote}>该活动未公布奖励明细</Text> : null}
      {item.unlimited ? <Text style={styles.activityNote}>长期开放</Text> : null}
    </Panel>
  );
}

function NewsSkeletonList() {
  const styles = useThemedStyles(makeStyles);
  return (
    <Panel style={styles.listPanel}>
      {[0, 1, 2].map((key) => (
        <View key={key} style={[styles.newsRow, key > 0 && styles.rowDivider]}>
          <Skeleton width={84} height={58} borderRadius={10} />
          <View style={styles.skeletonNewsBody}>
            <Skeleton width="80%" height={13} borderRadius={4} />
            <Skeleton width="55%" height={10} borderRadius={4} />
            <Skeleton width="35%" height={9} borderRadius={4} />
          </View>
        </View>
      ))}
    </Panel>
  );
}

function ActivitySkeletonCard() {
  const styles = useThemedStyles(makeStyles);
  return (
    <Panel style={styles.activityCard}>
      <View style={styles.skeletonActivityHead}>
        <Skeleton width="55%" height={15} borderRadius={5} />
        <Skeleton width={52} height={21} borderRadius={10} />
      </View>
      <Skeleton width="68%" height={10} borderRadius={4} />
      <View style={styles.skeletonRewardRow}>
        {[0, 1, 2, 3].map((key) => <Skeleton key={key} width={44} height={44} borderRadius={12} />)}
      </View>
    </Panel>
  );
}

function AnnouncementRow({ item, now, onPress }: { item: AnnouncementItem; now: number; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const meta = [formatRelativeTime(item.publishedAtMs, now) || item.publishedRaw, item.viewCount !== undefined ? `${item.viewCount} 阅读` : ''].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`打开公告 ${item.title}`} onPress={onPress} style={styles.newsRow}>
      {item.cover ? (
        <CachedImage source={{ uri: item.cover }} style={styles.newsCover} contentFit="cover" />
      ) : (
        <View style={[styles.newsCover, styles.newsCoverEmpty]}><Text style={styles.newsCoverFallback}>洛克</Text></View>
      )}
      <View style={styles.newsBody}>
        <View style={styles.newsTitleLine}>
          {item.sticky ? <Text style={styles.stickyTag}>置顶</Text> : null}
          <Text style={styles.newsTitle} numberOfLines={2}>{item.title}</Text>
        </View>
        {item.summary ? <Text style={styles.newsSummary} numberOfLines={2}>{item.summary}</Text> : null}
        <Text style={styles.newsMeta} numberOfLines={1}>{meta || '官方公告'}</Text>
      </View>
    </Pressable>
  );
}

function AnnouncementDetailView({ now }: { now: number }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { detail, detailBusy, detailError, closeAnnouncement } = useNewsData();
  if (detailBusy) {
    return <Panel style={styles.statePanel}><ActivityIndicator color={colors.primary} /><Text style={styles.stateText}>正在读取公告正文…</Text></Panel>;
  }
  if (detailError || !detail) {
    return (
      <Panel style={styles.statePanel}>
        <Text style={styles.stateTitle}>公告正文打不开</Text>
        <Text style={styles.stateText}>{detailError || '未取到公告内容。'}</Text>
        <Pressable accessibilityRole="button" onPress={closeAnnouncement} style={styles.stateAction}><Text style={styles.stateActionText}>返回列表</Text></Pressable>
      </Panel>
    );
  }
  const meta = [detail.authorName, formatRelativeTime(detail.publishedAtMs, now) || detail.publishedRaw, detail.viewCount !== undefined ? `${detail.viewCount} 阅读` : ''].filter(Boolean).join(' · ');
  // 公告封面和首个视频封面往往是同一张海报的两份资源，同屏渲染会像加载了两遍：只保留一张做海报。
  const videos = detail.media.filter((media) => media.kind === 'video');
  const images = detail.media.filter((media) => media.kind === 'image');
  const poster = detail.cover || videos[0]?.cover || videos[0]?.url;
  const extraVideoPosters = videos.slice(1).map((media) => media.cover || media.url).filter((url): url is string => Boolean(url));
  return (
    <Panel style={styles.detailPanel}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回公告列表" onPress={closeAnnouncement} style={styles.detailBack}>
        <Text style={styles.detailBackText}>‹ 返回列表</Text>
      </Pressable>
      <Text style={styles.detailTitle}>{detail.title}</Text>
      <Text style={styles.detailMeta}>{meta || '官方公告'}</Text>
      {poster ? <CachedImage source={{ uri: poster }} style={styles.detailCover} contentFit="cover" /> : null}
      {videos.length ? <Text style={styles.videoNote}>本条公告含 {videos.length} 段视频，请在游戏内或官网观看</Text> : null}
      {[...images.map((media) => media.url), ...extraVideoPosters]
        .filter((url): url is string => Boolean(url))
        .map((url, index) => (
          <View key={`${url}-${index}`} style={styles.mediaBox}>
            <CachedImage source={{ uri: url }} style={styles.mediaImage} contentFit="cover" />
          </View>
        ))}
      {detail.paragraphs.length ? (
        detail.paragraphs.map((paragraph, index) => <Text key={index} style={styles.detailParagraph}>{paragraph}</Text>)
      ) : (
        <Text style={styles.detailParagraph}>该公告只有图片或视频内容，暂无文字正文。</Text>
      )}
    </Panel>
  );
}

export default function NewsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const {
    announcements, newsBusy, newsError, newsHasMore, refreshNews, loadMoreNews,
    detail, detailBusy, detailError, openAnnouncement,
    activities, activitiesBusy, activitiesError, refreshActivities,
  } = useNewsData();
  const [tab, setTab] = useState<Tab>('news');
  const [loadingMore, setLoadingMore] = useState(false);
  const opening = Boolean(detail || detailBusy || detailError);
  const now = useNow(tab === 'activities' && !opening);
  const prevNewsCount = useRef(0);
  const prevActivitiesCount = useRef(0);

  useEffect(() => { void refreshNews(); }, [refreshNews]);
  useEffect(() => { void refreshActivities(); }, [refreshActivities]);

  useEffect(() => {
    if (announcements.length > 0 && prevNewsCount.current === 0) beginEntrance();
    prevNewsCount.current = announcements.length;
  }, [announcements.length]);
  useEffect(() => {
    if (activities.length > 0 && prevActivitiesCount.current === 0) beginEntrance();
    prevActivitiesCount.current = activities.length;
  }, [activities.length]);

  const orderedActivities = useMemo(() => {
    const weight = (item: ActivityItem) => {
      const state = activityState(item.startAt, item.endAt, now);
      return state === 'active' ? 0 : state === 'upcoming' ? 1 : state === 'unknown' ? 2 : 3;
    };
    return [...activities].sort((a, b) => weight(a) - weight(b) || (a.startAt ?? 0) - (b.startAt ?? 0));
  }, [activities, now]);

  const refreshing = tab === 'news' ? newsBusy : activitiesBusy;
  const onRefresh = () => { void (tab === 'news' ? refreshNews(true) : refreshActivities(true)); };
  const onLoadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try { await loadMoreNews(); } finally { setLoadingMore(false); }
  };

  return (
    <Page>
      <PageHeader title="公告与活动" back />
      <View style={styles.tabs}>
        <CollectionTabs<Tab> value={tab} onChange={setTab} accent={colors.primaryDark} options={[
          { key: 'news', label: announcements.length ? `公告 ${announcements.length}` : '公告' },
          { key: 'activities', label: activities.length ? `活动 ${activities.length}` : '活动' },
        ]} />
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}>

        {tab === 'news' ? (
          opening ? <AnnouncementDetailView now={now} /> : <>
            {newsError ? <Panel style={styles.statePanel}><Text style={styles.stateText}>{newsError}</Text><Pressable accessibilityRole="button" onPress={() => void refreshNews(true)} style={styles.stateAction}><Text style={styles.stateActionText}>重试</Text></Pressable></Panel> : null}
            {!announcements.length && newsBusy ? <NewsSkeletonList /> : null}
            {!announcements.length && !newsBusy && !newsError ? <Panel style={styles.statePanel}><Text style={styles.stateTitle}>暂无公告</Text><Text style={styles.stateText}>下拉可以重新获取。</Text></Panel> : null}
            {announcements.length ? (
              <Panel style={styles.listPanel}>
                {announcements.map((item, index) => (
                  <EntranceView key={item.id || `${item.title}-${index}`} delay={Math.min(index, 8) * 30} style={index > 0 ? styles.rowDivider : undefined}>
                    <AnnouncementRow item={item} now={now} onPress={() => void openAnnouncement(item.threadId || item.id)} />
                  </EntranceView>
                ))}
              </Panel>
            ) : null}
            {loadingMore ? <NewsSkeletonList /> : newsHasMore ? (
              <Pressable accessibilityRole="button" disabled={newsBusy} onPress={() => void onLoadMore()} style={styles.moreButton}>
                <Text style={styles.moreText}>加载更多公告</Text>
              </Pressable>
            ) : null}
            <Text style={styles.footNote}>公告内容来自游戏官方社区（RoCom 接口），仅供查询参考。</Text>
          </>
        ) : (
          <>
            {activitiesError ? <Panel style={styles.statePanel}><Text style={styles.stateText}>{activitiesError}</Text><Pressable accessibilityRole="button" onPress={() => void refreshActivities(true)} style={styles.stateAction}><Text style={styles.stateActionText}>重试</Text></Pressable></Panel> : null}
            {!activities.length && activitiesBusy ? <><ActivitySkeletonCard /><ActivitySkeletonCard /></> : null}
            {!activities.length && !activitiesBusy && !activitiesError ? <Panel style={styles.statePanel}><Text style={styles.stateTitle}>暂无活动</Text><Text style={styles.stateText}>下拉可以重新获取。</Text></Panel> : null}
            {orderedActivities.map((item, index) => (
              <EntranceView key={item.id} delay={Math.min(index, 8) * 45}>
                <ActivityCard item={item} now={now} />
              </EntranceView>
            ))}
            {activities.length ? <Text style={styles.footNote}>活动与奖励由官方小程序数据同步；图标为上游签名链接，过期时会显示占位。</Text> : null}
          </>
        )}
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  tabs: { paddingHorizontal: 12, paddingBottom: 8 },
  content: { paddingHorizontal: 12, paddingBottom: 26, gap: 9 },
  listPanel: { padding: 0, overflow: 'hidden' },
  rowDivider: { borderTopWidth: 1, borderTopColor: t.colors.lineSoft },
  skeletonNewsBody: { flex: 1, gap: 7 },
  skeletonActivityHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skeletonRewardRow: { flexDirection: 'row', gap: 10 },
  newsRow: { flexDirection: 'row', gap: 10, padding: 11, alignItems: 'center' },
  newsCover: { width: 84, height: 58, borderRadius: radius.sm, backgroundColor: t.colors.surfaceMuted },
  newsCoverEmpty: { alignItems: 'center', justifyContent: 'center' },
  newsCoverFallback: { color: t.colors.subtle, fontSize: font.label, fontWeight: '800' },
  newsBody: { flex: 1, minWidth: 0 },
  newsTitleLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  stickyTag: { overflow: 'hidden', color: '#fff', backgroundColor: t.colors.red, fontSize: font.caption, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5 },
  newsTitle: { flex: 1, color: t.colors.ink, fontSize: font.body, fontWeight: '800', lineHeight: 18 },
  newsSummary: { color: t.colors.muted, fontSize: font.label, lineHeight: 15, marginTop: 4 },
  newsMeta: { color: t.colors.muted, fontSize: font.caption, marginTop: 5 },
  moreButton: { minHeight: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.primaryPale },
  moreText: { color: t.colors.primaryDark, fontSize: font.meta, fontWeight: '800' },
  footNote: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 14, textAlign: 'center', paddingHorizontal: 8 },
  activityCard: { gap: 7 },
  activityHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activityName: { flex: 1, color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  statePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  stateText: { color: t.colors.muted, fontSize: font.label, lineHeight: 17, textAlign: 'center' },
  activityTime: { color: t.colors.muted, fontSize: font.caption },
  activityCountdown: { overflow: 'hidden', alignSelf: 'flex-start', color: t.colors.primaryDark, backgroundColor: t.colors.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, fontSize: font.caption, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rewardRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  rewardSlot: { width: 54, alignItems: 'center' },
  rewardImageBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  rewardImage: { width: 40, height: 40 },
  rewardFallback: { color: t.colors.primary, fontSize: 18 },
  rewardName: { color: t.colors.ink, fontSize: font.caption, fontWeight: '700', marginTop: 3, textAlign: 'center' },
  itemChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  itemChip: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', backgroundColor: t.colors.surfaceMuted, borderRadius: radius.xs, paddingHorizontal: 7, paddingVertical: 4 },
  itemChipImage: { width: 16, height: 16 },
  itemChipText: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '700', maxWidth: 120 },
  activityNote: { color: t.colors.subtle, fontSize: font.caption },
  statePanel: { alignItems: 'center', padding: 26, gap: 8 },
  stateTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  stateAction: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: t.colors.primaryPale },
  stateActionText: { color: t.colors.primaryDark, fontSize: font.meta, fontWeight: '800' },
  detailPanel: { gap: 9 },
  detailBack: { alignSelf: 'flex-start', paddingVertical: 2, paddingRight: 10 },
  detailBackText: { color: t.colors.primaryDark, fontSize: font.meta, fontWeight: '800' },
  detailTitle: { color: t.colors.ink, fontSize: font.display, fontWeight: '900', lineHeight: 27 },
  detailMeta: { color: t.colors.subtle, fontSize: font.caption },
  detailCover: { width: '100%', height: 168, borderRadius: radius.md, backgroundColor: t.colors.surfaceMuted },
  mediaBox: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: t.colors.surfaceMuted },
  mediaImage: { width: '100%', height: 178 },
  videoNote: { alignSelf: 'flex-start', color: t.colors.primaryDark, backgroundColor: t.colors.primarySoft, fontSize: font.caption, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.xs },
  detailParagraph: { color: t.colors.inkSoft, fontSize: font.body, lineHeight: 22 },
});
