import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Chip, EmptyState, Page, PageHeader, Panel } from '../components/ui';
import { CheckIcon, CopyIcon, RefreshIcon, TicketIcon } from '../components/icons';
import { useRedeemCodes } from '../context/AppContext';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { EntranceView, Skeleton } from '../components/motion';
import { formatDateTime } from '../news';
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

function statusTone(status: RedeemStatus, colors: Theme['colors']): { bg: string; fg: string } {
  switch (status) {
    case 'active': return { bg: colors.mint, fg: colors.greenDark };
    case 'expiring': return { bg: colors.cream, fg: colors.goldDark };
    case 'upcoming': return { bg: colors.primarySoft, fg: colors.primaryDark };
    case 'expired': return { bg: colors.surfaceMuted, fg: colors.subtle };
    default: return { bg: colors.surfaceMuted, fg: colors.muted };
  }
}

function CodeCard({ item, now, index }: { item: RedeemCode; now: number; index: number }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  const status = redeemStatus(item, now);
  const countdown = redeemCountdown(item, now);
  const tone = statusTone(status, colors);
  const expired = status === 'expired';
  // 公告没写截止时间、又发了很久的码，标一句提醒，避免让人以为一定能兑。
  const stale = status === 'unknown' && item.publishedAt !== undefined && now - item.publishedAt > 30 * DAY_MS;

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
        <View style={styles.cardHead}>
          <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
            <Text style={[styles.statusText, { color: tone.fg }]}>{redeemStatusLabel(status)}</Text>
          </View>
          <Text style={styles.confidence}>{item.confidence === 'official' ? '官方公告' : '网络整理'}</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`复制兑换码 ${item.code}`}
          onPress={() => void copy()}
          style={({ pressed }) => [styles.codeRow, pressed && styles.codeRowPressed]}>
          <Text selectable style={[styles.code, expired && styles.codeExpired]} numberOfLines={2}>{item.code}</Text>
          <View style={[styles.copyButton, copied && styles.copyButtonDone]}>
            {copied
              ? <CheckIcon size={13} color={colors.greenDark} />
              : <CopyIcon size={13} color={expired ? colors.subtle : colors.primaryDark} />}
            <Text style={[styles.copyText, copied && styles.copyTextDone]}>{copied ? '已复制' : '复制'}</Text>
          </View>
        </Pressable>

        <Text style={[styles.reward, expired && styles.muted]} numberOfLines={2}>
          {item.rewards.length ? item.rewards.join(' · ') : '公告未写明奖励内容'}
        </Text>

        <View style={styles.footRow}>
          <Text style={[styles.window, expired && styles.muted]} numberOfLines={1}>{formatRedeemWindow(item)}</Text>
          {countdown ? <Text style={styles.countdown}>距截止 {countdown}</Text> : null}
        </View>

        <Text style={styles.source} numberOfLines={2}>
          来源 · {item.sourceTitle ?? '未标注'}
          {stale ? '（发布已超 30 天，可能已失效）' : ''}
        </Text>
        {item.sourceUrl ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => { void Linking.openURL(item.sourceUrl!).catch(() => undefined); }}>
            <Text style={styles.sourceLink}>查看来源 ›</Text>
          </Pressable>
        ) : null}
      </Panel>
    </EntranceView>
  );
}

function CardSkeleton() {
  const styles = useThemedStyles(makeStyles);
  return (
    <Panel style={styles.card}>
      <View style={styles.skeletonHead}>
        <Skeleton width={54} height={19} borderRadius={10} />
        <Skeleton width={44} height={11} borderRadius={4} />
      </View>
      <Skeleton width="72%" height={20} borderRadius={6} />
      <Skeleton width="48%" height={11} borderRadius={4} />
      <Skeleton width="62%" height={10} borderRadius={4} />
    </Panel>
  );
}

export default function RedeemCodesScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { redeemCodes, redeemBusy, redeemError, redeemScannedAt, refreshRedeemCodes } = useRedeemCodes();
  const [filter, setFilter] = useState<RedeemFilter>('all');
  const [query, setQuery] = useState('');

  const now = useTick(redeemCodes);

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

  return (
    <Page>
      <PageHeader title="兑换码" back />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={redeemBusy} onRefresh={() => void refreshRedeemCodes(true)} tintColor={colors.primary} />}>

        <Panel variant="hero" style={styles.hero}>
          <View style={styles.heroHeading}>
            <View style={styles.heroIcon}><TicketIcon size={30} /></View>
            <View style={styles.heroText}>
              <Text style={styles.heroTitle}>兑换码合集</Text>
              <Text style={styles.heroHint}>来自官方公告与公开渠道整理；游戏内「设置 → 用户 → 兑换码」输入，奖励发到邮箱。</Text>
            </View>
          </View>
          <View style={styles.heroFoot}>
            <Text style={styles.heroCount}>
              未过期 {counts.available} 个{counts.expired ? ` · 已过期 ${counts.expired} 个` : ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="重新扫描官方公告里的兑换码"
              disabled={redeemBusy}
              onPress={() => void refreshRedeemCodes(true)}
              style={styles.refreshButton}>
              {redeemBusy ? <ActivityIndicator size="small" color={colors.primary} /> : <RefreshIcon size={16} />}
            </Pressable>
          </View>
        </Panel>

        <TextInput
          accessibilityLabel="搜索兑换码或奖励"
          value={query}
          onChangeText={setQuery}
          placeholder="搜索兑换码或奖励"
          placeholderTextColor={colors.subtle}
          style={styles.search}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />

        <View style={styles.chips}>
          <Chip label={`全部 ${counts.total}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label={`未过期 ${counts.available}`} selected={filter === 'available'} onPress={() => setFilter('available')} />
          <Chip label={`已过期 ${counts.expired}`} selected={filter === 'expired'} onPress={() => setFilter('expired')} />
        </View>

        {redeemError ? (
          <Panel style={styles.notice}>
            <Text style={styles.noticeText}>{redeemError}</Text>
          </Panel>
        ) : null}

        {redeemBusy && !redeemCodes.length ? <><CardSkeleton /><CardSkeleton /></> : null}

        {visible.map((item, index) => (
          <CodeCard key={`${item.code}-${item.announcementId ?? index}`} item={item} now={now} index={index} />
        ))}

        {!visible.length && !redeemBusy ? (
          <Panel style={styles.emptyPanel}>
            <EmptyState
              icon={<TicketIcon size={40} />}
              title={query ? '没有匹配的兑换码' : filter === 'expired' ? '暂时没有已过期的码' : '暂时没有未过期的码'}
              hint={query ? '试试兑换码关键字或奖励名称。' : '下拉可以重新扫描官方公告。'}
            />
          </Panel>
        ) : null}

        <Text style={styles.footNote}>
          {redeemScannedAt
            ? `最近一次扫描公告：${formatDateTime(redeemScannedAt, true)}\n`
            : ''}
          官方公告没有统一的兑换码接口，这里按公告正文里的「口令码 / 兑换码」段落自动提取；没写截止时间的码只代表公告未标注，不保证仍可兑换。
        </Text>
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingBottom: 26, gap: 9 },
  hero: { gap: 10 },
  heroHeading: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  heroIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  heroText: { flex: 1, gap: 4 },
  heroTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  heroHint: { color: t.colors.muted, fontSize: font.caption, lineHeight: 16 },
  heroFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, borderTopColor: t.colors.line, paddingTop: 8 },
  heroCount: { color: t.colors.inkSoft, fontSize: font.label, fontWeight: '800', flex: 1 },
  refreshButton: { width: 28, height: 28, borderRadius: 14, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center' },
  search: { backgroundColor: t.colors.card, color: t.colors.ink, borderRadius: radius.sm, borderWidth: 1, borderColor: t.colors.line, paddingHorizontal: 13, paddingVertical: 11, fontSize: font.meta, minHeight: 44 },
  chips: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  card: { gap: 7 },
  cardExpired: { opacity: 0.72 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  statusText: { fontSize: font.caption, fontWeight: '800' },
  confidence: { color: t.colors.subtle, fontSize: font.caption, fontWeight: '700' },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.colors.surfaceMuted, borderRadius: radius.sm, paddingHorizontal: 11, paddingVertical: 9, borderWidth: 1, borderColor: t.colors.lineSoft },
  codeRowPressed: { backgroundColor: t.colors.primarySoft },
  code: { flex: 1, color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900', letterSpacing: 0.4 },
  codeExpired: { color: t.colors.muted, textDecorationLine: 'line-through' },
  copyButton: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.xs, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line },
  copyButtonDone: { backgroundColor: t.colors.mint, borderColor: t.colors.mintBorder },
  copyText: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '800' },
  copyTextDone: { color: t.colors.greenDark },
  reward: { color: t.colors.ink, fontSize: font.body, fontWeight: '700' },
  muted: { color: t.colors.muted },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  window: { color: t.colors.muted, fontSize: font.caption, flexShrink: 1 },
  countdown: { overflow: 'hidden', color: t.colors.primaryDark, backgroundColor: t.colors.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, fontSize: font.caption, fontWeight: '800', fontVariant: ['tabular-nums'] },
  source: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 14 },
  sourceLink: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '800', textDecorationLine: 'underline' },
  notice: { backgroundColor: t.colors.cream, borderColor: t.colors.goldBorder, paddingVertical: 9 },
  noticeText: { color: t.colors.goldDark, fontSize: font.caption, lineHeight: 16 },
  skeletonHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emptyPanel: { alignItems: 'center', paddingVertical: 24 },
  footNote: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 15, textAlign: 'center', paddingHorizontal: 6, marginTop: 2 },
});
