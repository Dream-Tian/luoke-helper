import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Page, PageHeader, Panel } from '../components/ui';
import { CachedImage } from '../components/CachedImage';
import { useNewsData } from '../context/AppContext';
import { colors } from '../theme';
import {
  activityState, activityStateLabel, formatCountdown, formatDateTime, formatRelativeTime,
  type ActivityItem, type ActivityState, type AnnouncementItem,
} from '../news';

type Tab = 'news' | 'activities';

const STATE_TONE: Record<ActivityState, { bg: string; fg: string }> = {
  active: { bg: '#e6f6ee', fg: colors.green },
  upcoming: { bg: '#eef3ff', fg: '#4773d9' },
  ended: { bg: '#f2f1f5', fg: colors.muted },
  unknown: { bg: '#f2f1f5', fg: colors.muted },
};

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

function AnnouncementRow({ item, now, onPress }: { item: AnnouncementItem; now: number; onPress: () => void }) {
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
  const { detail, detailBusy, detailError, closeAnnouncement } = useNewsData();
  if (detailBusy) {
    return <Panel style={styles.statePanel}><ActivityIndicator color={colors.purple} /><Text style={styles.stateText}>正在读取公告正文…</Text></Panel>;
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
  const {
    announcements, newsBusy, newsError, newsHasMore, refreshNews, loadMoreNews,
    detail, detailBusy, detailError, openAnnouncement,
    activities, activitiesBusy, activitiesError, refreshActivities,
  } = useNewsData();
  const [tab, setTab] = useState<Tab>('news');
  const opening = Boolean(detail || detailBusy || detailError);
  const now = useNow(tab === 'activities' && !opening);

  useEffect(() => { void refreshNews(); }, [refreshNews]);
  useEffect(() => { void refreshActivities(); }, [refreshActivities]);

  const orderedActivities = useMemo(() => {
    const weight = (item: ActivityItem) => {
      const state = activityState(item.startAt, item.endAt, now);
      return state === 'active' ? 0 : state === 'upcoming' ? 1 : state === 'unknown' ? 2 : 3;
    };
    return [...activities].sort((a, b) => weight(a) - weight(b) || (a.startAt ?? 0) - (b.startAt ?? 0));
  }, [activities, now]);

  const refreshing = tab === 'news' ? newsBusy : activitiesBusy;
  const onRefresh = () => { void (tab === 'news' ? refreshNews(true) : refreshActivities(true)); };

  return (
    <Page>
      <PageHeader title="公告与活动" back />
      <View style={styles.tabs}>
        {([['news', `公告${announcements.length ? ` ${announcements.length}` : ''}`], ['activities', `活动${activities.length ? ` ${activities.length}` : ''}`]] as [Tab, string][])
          .map(([key, label]) => (
            <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)} style={[styles.tab, tab === key && styles.tabActive]}>
              <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
            </Pressable>
          ))}
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.purple} />}>

        {tab === 'news' ? (
          opening ? <AnnouncementDetailView now={now} /> : <>
            {newsError ? <Panel style={styles.statePanel}><Text style={styles.stateText}>{newsError}</Text><Pressable accessibilityRole="button" onPress={() => void refreshNews(true)} style={styles.stateAction}><Text style={styles.stateActionText}>重试</Text></Pressable></Panel> : null}
            {!announcements.length && newsBusy ? <Panel style={styles.statePanel}><ActivityIndicator color={colors.purple} /><Text style={styles.stateText}>正在读取官方公告…</Text></Panel> : null}
            {!announcements.length && !newsBusy && !newsError ? <Panel style={styles.statePanel}><Text style={styles.stateTitle}>暂无公告</Text><Text style={styles.stateText}>下拉可以重新获取。</Text></Panel> : null}
            {announcements.length ? (
              <Panel style={styles.listPanel}>
                {announcements.map((item, index) => (
                  <View key={item.id || `${item.title}-${index}`} style={index > 0 ? styles.rowDivider : undefined}>
                    <AnnouncementRow item={item} now={now} onPress={() => void openAnnouncement(item.threadId || item.id)} />
                  </View>
                ))}
              </Panel>
            ) : null}
            {newsHasMore ? (
              <Pressable accessibilityRole="button" disabled={newsBusy} onPress={() => void loadMoreNews()} style={styles.moreButton}>
                <Text style={styles.moreText}>{newsBusy ? '加载中…' : '加载更多公告'}</Text>
              </Pressable>
            ) : null}
            <Text style={styles.footNote}>公告内容来自游戏官方社区（RoCom 接口），仅供查询参考。</Text>
          </>
        ) : (
          <>
            {activitiesError ? <Panel style={styles.statePanel}><Text style={styles.stateText}>{activitiesError}</Text><Pressable accessibilityRole="button" onPress={() => void refreshActivities(true)} style={styles.stateAction}><Text style={styles.stateActionText}>重试</Text></Pressable></Panel> : null}
            {!activities.length && activitiesBusy ? <Panel style={styles.statePanel}><ActivityIndicator color={colors.purple} /><Text style={styles.stateText}>正在读取活动信息…</Text></Panel> : null}
            {!activities.length && !activitiesBusy && !activitiesError ? <Panel style={styles.statePanel}><Text style={styles.stateTitle}>暂无活动</Text><Text style={styles.stateText}>下拉可以重新获取。</Text></Panel> : null}
            {orderedActivities.map((item) => <ActivityCard key={item.id} item={item} now={now} />)}
            {activities.length ? <Text style={styles.footNote}>活动与奖励由官方小程序数据同步；图标为上游签名链接，过期时会显示占位。</Text> : null}
          </>
        )}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', justifyContent: 'flex-end', gap: 7, paddingHorizontal: 11, paddingBottom: 8 },
  tab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: '#f5f3f9' },
  tabActive: { backgroundColor: colors.purple },
  tabText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  tabTextActive: { color: '#fff' },
  content: { paddingHorizontal: 11, paddingBottom: 26, gap: 9 },
  listPanel: { padding: 0, overflow: 'hidden' },
  rowDivider: { borderTopWidth: 1, borderTopColor: '#f2f1f6' },
  newsRow: { flexDirection: 'row', gap: 10, padding: 11, alignItems: 'center' },
  newsCover: { width: 84, height: 58, borderRadius: 10, backgroundColor: '#f3f2f7' },
  newsCoverEmpty: { alignItems: 'center', justifyContent: 'center' },
  newsCoverFallback: { color: '#c3c0cf', fontSize: 11, fontWeight: '800' },
  newsBody: { flex: 1, minWidth: 0 },
  newsTitleLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  stickyTag: { overflow: 'hidden', color: '#fff', backgroundColor: '#e0625f', fontSize: 9, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5 },
  newsTitle: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '800', lineHeight: 18 },
  newsSummary: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  newsMeta: { color: '#a6a9b4', fontSize: 9, marginTop: 5 },
  moreButton: { minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lavenderBlue },
  moreText: { color: '#4773d9', fontSize: 12, fontWeight: '800' },
  footNote: { color: '#a6a9b4', fontSize: 9, lineHeight: 14, textAlign: 'center', paddingHorizontal: 8 },
  activityCard: { gap: 7 },
  activityHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activityName: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '900' },
  statePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  stateText: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  activityTime: { color: colors.muted, fontSize: 10 },
  activityCountdown: { overflow: 'hidden', alignSelf: 'flex-start', color: '#4973d4', backgroundColor: '#edf3ff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99, fontSize: 10, fontWeight: '800' },
  rewardRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  rewardSlot: { width: 54, alignItems: 'center' },
  rewardImageBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#f7f6fb', alignItems: 'center', justifyContent: 'center' },
  rewardImage: { width: 40, height: 40 },
  rewardFallback: { color: '#c4a8ea', fontSize: 18 },
  rewardName: { color: colors.ink, fontSize: 9, fontWeight: '700', marginTop: 3, textAlign: 'center' },
  itemChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  itemChip: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', backgroundColor: '#f5f4f9', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 },
  itemChipImage: { width: 16, height: 16 },
  itemChipText: { color: colors.purpleDark, fontSize: 10, fontWeight: '700', maxWidth: 120 },
  activityNote: { color: '#a6a9b4', fontSize: 9 },
  statePanel: { alignItems: 'center', padding: 26, gap: 8 },
  stateTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  stateAction: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.lavenderBlue },
  stateActionText: { color: '#4773d9', fontSize: 12, fontWeight: '800' },
  detailPanel: { gap: 9 },
  detailBack: { alignSelf: 'flex-start', paddingVertical: 2, paddingRight: 10 },
  detailBackText: { color: colors.purple, fontSize: 12, fontWeight: '800' },
  detailTitle: { color: colors.ink, fontSize: 18, fontWeight: '900', lineHeight: 25 },
  detailMeta: { color: '#a6a9b4', fontSize: 10 },
  detailCover: { width: '100%', height: 168, borderRadius: 12, backgroundColor: '#f3f2f7' },
  mediaBox: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#f3f2f7' },
  mediaImage: { width: '100%', height: 178 },
  videoNote: { alignSelf: 'flex-start', color: '#4773d9', backgroundColor: '#eef3ff', fontSize: 10, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  detailParagraph: { color: '#3a3d47', fontSize: 13, lineHeight: 22 },
});
