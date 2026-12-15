import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { CachedImage } from '../components/CachedImage';
import { EmptyState, Page, PageHeader, Panel } from '../components/ui';
import { CheckIcon, CopyIcon, RefreshIcon, SearchIcon, TicketIcon } from '../components/icons';
import { useRedeemCodes } from '../context/AppContext';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { EntranceView, Skeleton } from '../components/motion';
import { formatDateTime } from '../news';
import { loadRewardIcons } from '../redeem-reward-icons';
import {
  filterRedeemCodes, formatRedeemWindow, redeemCountdown, redeemStatus, redeemStatusLabel,
  type RedeemCode, type RedeemFilter, type RedeemStatus,
} from '../redeem-codes';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 有 2 天内截止的码才按秒跳动，其余 30 秒刷新一次即可。 */
function useTick(codes: RedeemCode[]): number {
  const [now, setNow] = useState(() => Date.now());
  const urgent = codes.some((code) => code.endAt !== undefined && code.endAt > now && code.endAt - now < 2 * DAY_MS);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), urgent ? 1000 : 30000);
    return () => clearInterval(timer);
  }, [urgent]);
  return now;
}

/** 按奖励名称补图标；查不到的奖励保持纯文字。 */
function useRewardIcons(codes: RedeemCode[]): Record<string, string> {
  const [icons, setIcons] = useState<Record<string, string>>({});
  const names = useMemo(() => {
    const values = new Set<string>();
    codes.forEach((code) => code.rewards.forEach((reward) => values.add(reward.name)));
    return [...values].sort();
  }, [codes]);

  useEffect(() => {
    if (!names.length) return;
    let cancelled = false;
    void loadRewardIcons(names).then((found) => {
      if (!cancelled && Object.keys(found).length) {
        setIcons((current) => ({ ...current, ...found }));
      }
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [names]);

  return icons;
}

function statusTone(status: RedeemStatus, colors: Theme['colors']): { bg: string; fg: string } {
  switch (status) {
    case 'active': return { bg: colors.mint, fg: colors.greenDark };
    case 'expiring': return { bg: colors.cream, fg: colors.goldDark };
    case 'upcoming': return { bg: colors.primarySoft, fg: colors.primaryDark };
    case 'expired': return { bg: colors.surfaceMuted, fg: colors.subtle };
    default: return { bg: colors.surfaceMuted, fg: colors.muted };
  }
}

function CodeCard({ item, now, index, rewardIcons }: {
  item: RedeemCode;
  now: number;
  index: number;
  rewardIcons: Record<string, string>;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  const status = redeemStatus(item, now);
  const countdown = redeemCountdown(item, now);
  const tone = statusTone(status, colors);
  const expired = status === 'expired';
  const hasWindow = item.startAt !== undefined || item.endAt !== undefined;
  const windowLabel = hasWindow ? formatRedeemWindow(item) : '';
  const longCode = item.code.length > 14;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(item.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <EntranceView delay={Math.min(index, 8) * 40}>
      <Panel style={[styles.card, expired && styles.cardExpired]}>
        {hasWindow ? (
          <View style={styles.cardTop}>
            <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
              <Text style={[styles.statusText, { color: tone.fg }]}>{redeemStatusLabel(status)}</Text>
            </View>
            {countdown ? <Text style={styles.countdown}>距截止 {countdown}</Text> : null}
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`复制兑换码 ${item.code}`}
          onPress={() => void copy()}
          style={({ pressed }) => [styles.codeRow, pressed && styles.codeRowPressed]}>
          <Text
            selectable
            style={[styles.code, longCode && styles.codeLong, expired && styles.codeExpired]}
            numberOfLines={2}>
            {item.code}
          </Text>
          <View style={[styles.copyButton, copied && styles.copyButtonDone]}>
            {copied
              ? <CheckIcon size={14} color={colors.greenDark} />
              : <CopyIcon size={14} color={expired ? colors.subtle : colors.primaryDark} />}
            <Text style={[styles.copyText, copied && styles.copyTextDone, expired && !copied && styles.copyTextExpired]}>
              {copied ? '已复制' : '复制'}
            </Text>
          </View>
        </Pressable>

        <View style={styles.rewardRow}>
          {item.rewards.length ? item.rewards.map((reward, rewardIndex) => (
            <View key={`${reward.name}-${rewardIndex}`} style={styles.rewardChip}>
              {rewardIcons[reward.name] ? (
                <CachedImage source={{ uri: rewardIcons[reward.name] }} style={styles.rewardIcon} />
              ) : null}
              <Text style={styles.rewardText} numberOfLines={1}>{reward.label}</Text>
            </View>
          )) : (
            <Text style={[styles.noReward, expired && styles.muted]}>接口未标注奖励内容</Text>
          )}
        </View>

        {hasWindow ? (
          <Text style={[styles.window, expired && styles.muted]} numberOfLines={2}>{windowLabel}</Text>
        ) : null}
      </Panel>
    </EntranceView>
  );
}

function CardSkeleton() {
  const styles = useThemedStyles(makeStyles);
  return (
    <Panel style={styles.card}>
      <Skeleton width={58} height={18} borderRadius={9} />
      <Skeleton width="78%" height={46} borderRadius={radius.sm} />
      <View style={styles.skeletonRewards}>
        <Skeleton width={78} height={24} borderRadius={radius.pill} />
        <Skeleton width={64} height={24} borderRadius={radius.pill} />
      </View>
      <Skeleton width="52%" height={10} borderRadius={4} />
    </Panel>
  );
}

export default function RedeemCodesScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { redeemCodes, redeemBusy, redeemError, redeemMeta, redeemSyncedAt, refreshRedeemCodes } = useRedeemCodes();
  const [filter, setFilter] = useState<RedeemFilter>('all');
  const [query, setQuery] = useState('');

  const now = useTick(redeemCodes);
  const rewardIcons = useRewardIcons(redeemCodes);

  useEffect(() => { void refreshRedeemCodes(); }, [refreshRedeemCodes]);

  const counts = useMemo(() => {
    let available = 0;
    let expired = 0;
    redeemCodes.forEach((code) => {
      if (redeemStatus(code, now) === 'expired') expired += 1;
      else available += 1;
    });
    return { available, expired, total: redeemCodes.length };
  }, [redeemCodes, now]);

  const visible = useMemo(
    () => filterRedeemCodes(redeemCodes, filter, query, now),
    [redeemCodes, filter, query, now],
  );

  const tabs: { key: RedeemFilter; label: string; count: number }[] = [
    { key: 'all', label: '全部', count: counts.total },
    { key: 'available', label: '未过期', count: counts.available },
    { key: 'expired', label: '已过期', count: counts.expired },
  ];

  return (
    <Page>
      <PageHeader
        title="兑换码"
        back
        action={(
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="刷新兑换码"
            disabled={redeemBusy}
            onPress={() => void refreshRedeemCodes(true)}
            hitSlop={8}
            style={({ pressed }) => [styles.refreshButton, pressed && styles.refreshButtonPressed]}>
            {redeemBusy
              ? <ActivityIndicator size="small" color={colors.primary} />
              : <RefreshIcon size={16} />}
          </Pressable>
        )}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl
            refreshing={redeemBusy}
            onRefresh={() => void refreshRedeemCodes(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        )}>

        {redeemMeta?.event || redeemMeta?.updatedAt ? (
          <View style={styles.contextRow}>
            <View style={styles.contextDot} />
            <Text style={styles.eventTitle} numberOfLines={1}>{redeemMeta?.event ?? '自建接口'}</Text>
            {redeemMeta?.updatedAt ? (
              <Text style={styles.eventDate}>更新于 {redeemMeta.updatedAt}</Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.searchBar}>
          <SearchIcon size={16} color={colors.subtle} />
          <TextInput
            accessibilityLabel="搜索兑换码或奖励"
            value={query}
            onChangeText={setQuery}
            placeholder="搜索兑换码或奖励"
            placeholderTextColor={colors.subtle}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="清除搜索" hitSlop={8} onPress={() => setQuery('')}>
              <Text style={styles.clearIcon}>×</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.segment}>
          {tabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                accessibilityLabel={`${tab.label} ${tab.count} 个`}
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(tab.key)}
                style={[styles.segmentItem, active && styles.segmentItemActive]}>
                <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>{tab.label}</Text>
                <Text style={[styles.segmentCount, active && styles.segmentCountActive]}>{tab.count}</Text>
              </Pressable>
            );
          })}
        </View>

        {redeemError ? (
          <Panel style={styles.notice}>
            <Text style={styles.noticeText}>{redeemError}</Text>
          </Panel>
        ) : null}

        {redeemBusy && !redeemCodes.length ? <><CardSkeleton /><CardSkeleton /></> : null}

        {visible.map((item, index) => (
          <CodeCard key={`${item.code}-${index}`} item={item} now={now} index={index} rewardIcons={rewardIcons} />
        ))}

        {!visible.length && !redeemBusy && !redeemError ? (
          <Panel style={styles.emptyPanel}>
            <EmptyState
              icon={<TicketIcon size={40} />}
              title={query ? '没有匹配的兑换码' : filter === 'expired' ? '没有已过期的码' : '暂时没有兑换码'}
              hint={query ? '试试别的兑换码关键字或奖励名称。' : '下拉刷新或点右上角按钮重新获取。'}
            />
          </Panel>
        ) : null}

        {redeemSyncedAt ? (
          <View style={styles.footer}>
            <Text style={styles.footerText}>最近同步：{formatDateTime(redeemSyncedAt, true)}</Text>
          </View>
        ) : null}
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 26, gap: 10 },
  refreshButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  refreshButtonPressed: { opacity: 0.65 },
  contextRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 2, minHeight: 20 },
  contextDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.primary },
  eventTitle: { flex: 1, color: t.colors.inkSoft, fontSize: font.body, fontWeight: '800' },
  eventDate: { color: t.colors.subtle, fontSize: font.caption, fontWeight: '700' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line },
  searchInput: { flex: 1, padding: 0, color: t.colors.ink, fontSize: font.body },
  clearIcon: { color: t.colors.subtle, fontSize: font.title, fontWeight: '700', lineHeight: font.title },
  segment: { flexDirection: 'row', alignItems: 'center', gap: 3, padding: 3, borderRadius: radius.md, backgroundColor: t.colors.surfaceMuted },
  segmentItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 36, borderRadius: radius.sm, paddingHorizontal: 6 },
  segmentItemActive: { backgroundColor: t.colors.primary },
  segmentLabel: { color: t.colors.muted, fontSize: font.meta, fontWeight: '800' },
  segmentLabelActive: { color: t.colors.onPrimary },
  segmentCount: { color: t.colors.subtle, fontSize: font.caption, fontWeight: '800' },
  segmentCountActive: { color: t.colors.onPrimary },
  notice: { backgroundColor: t.colors.cream, borderColor: t.colors.goldBorder, paddingVertical: 9, paddingHorizontal: 12 },
  noticeText: { color: t.colors.goldDark, fontSize: font.caption, lineHeight: 16 },
  card: { backgroundColor: t.colors.card, borderColor: t.colors.line, padding: 12, gap: 9 },
  cardExpired: { opacity: 0.68 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  statusText: { fontSize: font.caption, fontWeight: '800' },
  countdown: { overflow: 'hidden', color: t.colors.inkSoft, backgroundColor: t.colors.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, fontSize: font.caption, fontWeight: '800', fontVariant: ['tabular-nums'] },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.colors.surfaceMuted, borderRadius: radius.sm, paddingHorizontal: 11, paddingVertical: 10, borderWidth: 1, borderColor: t.colors.lineSoft },
  codeRowPressed: { backgroundColor: t.colors.primarySoft },
  code: { flex: 1, color: t.colors.ink, fontSize: font.title, fontWeight: '900', lineHeight: 23, letterSpacing: 0.2 },
  codeLong: { fontSize: font.subtitle, lineHeight: 20 },
  codeExpired: { color: t.colors.muted, textDecorationLine: 'line-through' },
  copyButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line },
  copyButtonDone: { backgroundColor: t.colors.mint, borderColor: t.colors.mintBorder },
  copyText: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '800' },
  copyTextDone: { color: t.colors.greenDark },
  copyTextExpired: { color: t.colors.subtle },
  rewardRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rewardChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: t.colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
  rewardIcon: { width: 16, height: 16 },
  rewardText: { flexShrink: 1, color: t.colors.inkSoft, fontSize: font.meta, fontWeight: '700' },
  noReward: { color: t.colors.subtle, fontSize: font.meta },
  window: { color: t.colors.muted, fontSize: font.caption, lineHeight: 15 },
  muted: { color: t.colors.subtle },
  skeletonRewards: { flexDirection: 'row', gap: 6 },
  emptyPanel: { alignItems: 'center', paddingVertical: 24 },
  footer: { gap: 5, paddingTop: 12, paddingHorizontal: 2, borderTopWidth: 1, borderTopColor: t.colors.line, marginTop: 2 },
  footerText: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 16 },
});
