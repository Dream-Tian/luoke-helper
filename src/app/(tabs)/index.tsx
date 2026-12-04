import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { HomeFeatureIcon, Page, PageHeader, Panel, SectionTitle } from '../../components/ui';
import { BellIcon, BreedIcon, EggGlyph, GlassIcon, HistoryIcon, NewsIcon, PlayerCardIcon, RefreshIcon, SceneIcon, SearchIcon, ShinyEggIcon, SizeIcon, TicketIcon, WorldIcon } from '../../components/icons';
import { useDashboardData } from '../../context/AppContext';
import { useMerchantAlert } from '../../context/MerchantAlertContext';
import { MerchantGood } from '../../rocom';
import { matchWatchedGoods } from '../../merchant-alert';
import { font, radius, Theme, useTheme, useThemedStyles } from '../../theme';
import { CachedImage } from '../../components/CachedImage';
import { EntranceView, PressableScale, Skeleton, beginEntrance } from '../../components/motion';

const FEATURE_TILE_WIDTH = 46;
const FEATURE_GAP = 14;

function countdownToMerchant(now: number, nextRefreshAt?: number): { label: string; time: string } {
  if (nextRefreshAt && nextRefreshAt > now) {
    const remaining = Math.floor((nextRefreshAt - now) / 1000);
    const hours = String(Math.floor(remaining / 3600)).padStart(2, '0');
    const minutes = String(Math.floor((remaining % 3600) / 60)).padStart(2, '0');
    const seconds = String(remaining % 60).padStart(2, '0');
    return { label: '距刷新', time: `${hours}:${minutes}:${seconds}` };
  }
  const shanghaiNow = new Date(now + 8 * 60 * 60 * 1000);
  const hour = shanghaiNow.getUTCHours();
  const rounds = [8, 12, 16, 20];
  const next = rounds.find((round) => round > hour);
  const targetHour = next ?? 8;
  const addDay = next === undefined ? 1 : 0;
  const target = Date.UTC(
    shanghaiNow.getUTCFullYear(),
    shanghaiNow.getUTCMonth(),
    shanghaiNow.getUTCDate() + addDay,
    targetHour,
  ) - 8 * 60 * 60 * 1000;
  const remaining = Math.max(0, Math.floor((target - now) / 1000));
  const hours = String(Math.floor(remaining / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((remaining % 3600) / 60)).padStart(2, '0');
  const seconds = String(remaining % 60).padStart(2, '0');
  return { label: hour >= 8 ? '距刷新' : '距开市', time: `${hours}:${minutes}:${seconds}` };
}

function formatMerchantUpdate(value?: string, fetchedAt?: string): string {
  if (!value && !fetchedAt) return '数据由 RoCom 接口提供';
  const displayValue = value || fetchedAt || '';
  const numeric = Number(displayValue);
  const date = Number.isFinite(numeric)
    ? new Date(numeric < 100000000000 ? numeric * 1000 : numeric)
    : new Date(displayValue);
  if (Number.isNaN(date.getTime())) return `数据更新于 ${displayValue}`;
  const prefix = value ? '数据更新于' : '本机获取于';
  return `${prefix} ${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function MerchantFooter({ nextRefreshAt, updatedAt, fetchedAt }: {
  nextRefreshAt?: number;
  updatedAt?: string;
  fetchedAt?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const [now, setNow] = useState(() => Date.now());
  const countdown = React.useMemo(() => countdownToMerchant(now, nextRefreshAt), [now, nextRefreshAt]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <View style={styles.merchantFoot}>
      <Text style={styles.countdownPill}>{countdown.label} {countdown.time}</Text>
      <Text style={styles.updateText} numberOfLines={1}>{formatMerchantUpdate(updatedAt, fetchedAt)}</Text>
    </View>
  );
}

// 需要柔和高亮提示的重点商品
const HIGHLIGHT_GOODS = ['棱镜球', '国王球', '祝福项坠'];

function MerchantItemCard({ item, index, big }: { item: MerchantGood; index: number; big: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const [failedImage, setFailedImage] = useState<string>();
  const highlighted = HIGHLIGHT_GOODS.some((name) => item.name.includes(name));
  return (
    <EntranceView delay={Math.min(index, 8) * 45} dy={8}>
      <View style={[styles.merchantItem, big && styles.merchantItemBig, highlighted && styles.merchantItemHighlight]}>
        <View style={[styles.merchantImageBox, big && styles.merchantImageBoxBig]}>
          {item.image && item.image !== failedImage ? (
            <CachedImage source={{ uri: item.image }} style={[styles.merchantImage, big && styles.merchantImageBig]} onError={() => setFailedImage(item.image)} />
          ) : (
            <Text style={styles.merchantFallback}>✦</Text>
          )}
        </View>
        <Text
          style={[styles.merchantItemName, highlighted && styles.merchantItemNameHighlight]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}>{item.name}</Text>
      </View>
    </EntranceView>
  );
}

function MerchantSkeletonRow({ big }: { big: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.merchantSkeleton}>
      {[0, 1, 2, 3].map((key) => (
        <View key={key} style={[styles.merchantItem, big && styles.merchantItemBig]}>
          <Skeleton width={big ? 26 : 18} height={big ? 26 : 18} borderRadius={6} />
          <Skeleton width={big ? 32 : 26} height={7} borderRadius={4} style={{ marginTop: 6 }} />
        </View>
      ))}
    </View>
  );
}

// 功能入口沿用之前的图标样式：柔和彩色底 + 彩色图形（用户偏好），紧凑左对齐排布。
function FeatureTile({ label, onPress, tile, children }: { label: string; onPress: () => void; tile?: 'mint' | 'lilac' | 'cream'; children: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <PressableScale style={styles.featureTile} accessibilityRole="button" accessibilityLabel={`打开${label}`} onPress={onPress}>
      <View style={[styles.featureIcon, tile === 'mint' && styles.featureIconMint, tile === 'lilac' && styles.featureIconLilac, tile === 'cream' && styles.featureIconCream]}>
        {children}
      </View>
      <Text numberOfLines={1} style={styles.featureLabel}>{label}</Text>
    </PressableScale>
  );
}

export default function DashboardScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const {
    apiKeyConfigured, merchant, merchantBusy, merchantError, refreshMerchant,
  } = useDashboardData();
  const { settings: alertSettings } = useMerchantAlert();
  const goodsCount = merchant?.goods.length ?? 0;
  const { width: windowWidth } = useWindowDimensions();
  const featureContentWidth = Math.max(0, windowWidth - 48);
  const featureColumns = Math.max(1, Math.floor((featureContentWidth + FEATURE_GAP) / (FEATURE_TILE_WIDTH + FEATURE_GAP)));
  const featureRowWidth = featureColumns * FEATURE_TILE_WIDTH + (featureColumns - 1) * FEATURE_GAP;
  const featureOffset = Math.max(0, (featureContentWidth - featureRowWidth) / 2);
  const featureItems = [
    { label: '家园信息', onPress: () => router.push('/home'), icon: <HomeFeatureIcon size={26} /> },
    { label: '场景详情', tile: 'mint' as const, onPress: () => router.push('/home-scene'), icon: <SceneIcon size={26} /> },
    { label: '世界信息', tile: 'lilac' as const, onPress: () => router.push('/world'), icon: <WorldIcon size={26} /> },
    { label: '玩家名片', tile: 'mint' as const, onPress: () => router.push('/player-card'), icon: <PlayerCardIcon size={26} /> },
    { label: '可繁殖查询', tile: 'mint' as const, onPress: () => router.push('/breed-results'), icon: <BreedIcon size={26} /> },
    { label: '蛋体型', tile: 'cream' as const, onPress: () => router.push('/size-guide'), icon: <SizeIcon size={26} /> },
    { label: '查蛋鉴定', tile: 'mint' as const, onPress: () => router.push('/egg-query'), icon: <EggGlyph size={26} /> },
    { label: '异色蛋收集', onPress: () => router.push('/shiny-eggs'), icon: <ShinyEggIcon size={26} /> },
    { label: '炫彩统计', tile: 'cream' as const, onPress: () => router.push('/glass-stats'), icon: <GlassIcon size={26} /> },
    { label: '公告活动', tile: 'lilac' as const, onPress: () => router.push('/news'), icon: <NewsIcon size={26} /> },
    { label: '兑换码', tile: 'cream' as const, onPress: () => router.push('/redeem-codes'), icon: <TicketIcon size={26} /> },
    { label: '全局搜索', tile: 'lilac' as const, onPress: () => router.push('/search'), icon: <SearchIcon size={26} /> },
  ];
  const featureRows = [];
  for (let index = 0; index < featureItems.length; index += featureColumns) {
    featureRows.push(featureItems.slice(index, index + featureColumns));
  }
  const bigGoods = goodsCount > 0 && goodsCount <= 4;
  const watchedGoods = matchWatchedGoods(merchant?.goods).keywords.length > 0;
  const prevGoodsCount = useRef(0);

  useEffect(() => {
    // 商品从无到有时打开进场动画窗口；已有商品的刷新不重播。
    if (goodsCount > 0 && prevGoodsCount.current === 0) beginEntrance();
    prevGoodsCount.current = goodsCount;
  }, [goodsCount]);

  return (
    <Page>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <PageHeader title="洛克助手" />
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Panel variant="hero" style={styles.merchantPanel}>
            <View style={styles.merchantHeading}>
              <View style={styles.merchantTitleLine}>
                <Text style={styles.merchantTitle}>远行商人</Text>
                <View style={[styles.openPill, merchant?.isOpen && styles.openPillOn]}>
                  <View style={[styles.openDot, merchant?.isOpen && styles.openDotOn]} />
                  <Text style={[styles.openText, merchant?.isOpen && styles.openTextOn]}>{merchant?.isOpen ? '营业中' : merchantBusy ? '查询中' : '营业状态未知'}</Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="查看远行商人记录与上架统计"
                onPress={() => router.push('/merchant-history')}
                style={styles.bellButton}>
                <HistoryIcon size={17} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={alertSettings.enabled ? '远行商人提醒已开启，打开提醒设置' : '打开远行商人提醒设置'}
                onPress={() => router.push('/settings')}
                style={styles.bellButton}>
                <BellIcon size={17} color={watchedGoods ? colors.goldDark : alertSettings.enabled ? colors.primaryDark : colors.muted} />
                {watchedGoods && alertSettings.enabled ? <View style={styles.bellDot} /> : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="刷新远行商人商品"
                onPress={() => void refreshMerchant(true)}
                disabled={merchantBusy}
                style={styles.refreshButton}>
                {merchantBusy ? <ActivityIndicator size="small" color={colors.primary} /> : <RefreshIcon size={17} />}
              </Pressable>
            </View>
            {goodsCount ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.goodsList}>
                {merchant!.goods.map((item, index) => <MerchantItemCard key={`${item.category}-${item.name}-${index}`} item={item} index={index} big={bigGoods} />)}
              </ScrollView>
            ) : merchantBusy ? (
              <MerchantSkeletonRow big />
            ) : merchantError ? (
              <View style={styles.merchantEmpty}>
                <Text style={styles.mutedText}>{merchantError}</Text>
                <Pressable onPress={() => void refreshMerchant(true)}><Text style={styles.retryText}>重试</Text></Pressable>
              </View>
            ) : (
              <View style={styles.merchantEmpty}>
                <Text style={styles.mutedText}>{apiKeyConfigured ? '当前没有可展示的在售商品' : '正在准备查询服务…'}</Text>
              </View>
            )}
            {goodsCount && merchantError ? <Text style={styles.mutedText}>{merchantError}</Text> : null}
            <MerchantFooter
              nextRefreshAt={merchant?.nextRefreshAt}
              updatedAt={merchant?.updatedAt}
              fetchedAt={merchant?.fetchedAt}
            />
          </Panel>

          <Panel style={styles.featuresPanel}>
            <SectionTitle title="更多功能" />
            <View style={styles.featureGrid}>
              {featureRows.map((row, rowIndex) => (
                <View key={`feature-row-${rowIndex}`} style={[styles.featureRow, { marginLeft: featureOffset }]}>
                  {row.map((item) => (
                    <FeatureTile key={item.label} label={item.label} tile={item.tile} onPress={item.onPress}>{item.icon}</FeatureTile>
                  ))}
                </View>
              ))}
            </View>
          </Panel>


        </ScrollView>
      </KeyboardAvoidingView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12, gap: 10 },
  merchantPanel: { padding: 12, borderRadius: radius.lg },
  merchantHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  merchantTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  merchantTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  openPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.colors.surfaceMuted, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  openPillOn: { backgroundColor: t.colors.mint },
  openDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: t.colors.subtle },
  openDotOn: { backgroundColor: t.colors.green },
  openText: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  openTextOn: { color: t.colors.greenDark, fontWeight: '800' },
  refreshButton: { width: 30, height: 30, borderRadius: 15, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center', marginLeft: 7 },
  bellButton: { width: 30, height: 30, borderRadius: 15, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center', marginLeft: 7 },
  bellDot: { position: 'absolute', top: 5, right: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.gold },
  goodsList: { flexGrow: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, paddingTop: 8, paddingBottom: 5 },
  merchantSkeleton: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, paddingTop: 8, paddingBottom: 5 },
  merchantItem: { width: 44, minHeight: 45, borderRadius: radius.sm, backgroundColor: t.colors.cardGlass, borderWidth: 1, borderColor: t.colors.cardGlassBorder, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, paddingVertical: 5 },
  merchantItemBig: { width: 57, minHeight: 56 },
  merchantItemHighlight: { backgroundColor: t.colors.cream, borderWidth: 1.5, borderColor: t.colors.gold },
  merchantImageBox: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center' },
  merchantImageBoxBig: { width: 30, height: 30 },
  merchantImage: { width: 20, height: 20 },
  merchantImageBig: { width: 28, height: 28 },
  merchantFallback: { color: t.colors.primary, fontSize: 15 },
  merchantItemName: { color: t.colors.ink, fontSize: font.caption - 1, lineHeight: 12, fontWeight: '700', textAlign: 'center', marginTop: 3 },
  merchantItemNameHighlight: { color: t.colors.goldDark },
  merchantEmpty: { minHeight: 66, gap: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 },
  mutedText: { color: t.colors.muted, fontSize: font.label, textAlign: 'center', lineHeight: 16 },
  retryText: { color: t.colors.primaryDark, fontSize: font.meta, fontWeight: '800', padding: 3 },
  merchantFoot: { borderTopWidth: 1, borderTopColor: t.colors.line, paddingTop: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 5 },
  countdownPill: { overflow: 'hidden', borderRadius: radius.pill, color: t.colors.primaryDark, backgroundColor: t.colors.primarySoft, paddingHorizontal: 9, paddingVertical: 4, fontSize: font.caption, fontWeight: '800', fontVariant: ['tabular-nums'] },
  updateText: { color: t.colors.subtle, fontSize: font.caption, flex: 1, textAlign: 'right' },
  featuresPanel: { padding: 12 },
  featureGrid: { marginTop: 8, gap: 10 },
  featureRow: { flexDirection: 'row', columnGap: FEATURE_GAP },
  featureTile: { width: FEATURE_TILE_WIDTH, alignItems: 'center', minHeight: 54 },
  featureIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: t.colors.tileBlue, borderWidth: 1, borderColor: t.colors.tileBlueBorder, alignItems: 'center', justifyContent: 'center' },
  featureIconMint: { backgroundColor: t.colors.mint, borderColor: t.colors.mintBorder },
  featureIconLilac: { backgroundColor: t.colors.lilac, borderColor: t.colors.lilacBorder },
  featureIconCream: { backgroundColor: t.colors.cream, borderColor: t.colors.goldBorder },
  featureLabel: { color: t.colors.ink, fontSize: 9, fontWeight: '800', marginTop: 4, textAlign: 'center' },
});
