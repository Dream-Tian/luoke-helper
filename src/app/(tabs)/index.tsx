import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Page } from '../../components/ui';
import { BellIcon, RefreshIcon } from '../../components/icons';
import { useDashboardData } from '../../context/AppContext';
import { useMerchantAlert } from '../../context/MerchantAlertContext';
import { MerchantGood } from '../../rocom';
import { matchWatchedGoods } from '../../merchant-alert';
import { isMerchantClosed } from '../../merchant';
import { collectionColors as palette, font, radius, Theme, useTheme, useThemedStyles } from '../../theme';
import { CachedImage } from '../../components/CachedImage';
import { EntranceView, PressableScale, Skeleton, beginEntrance } from '../../components/motion';

const scenes = require('../../../assets/dashboard/scenes.png');
const shortcuts = [
  { label: '查蛋鉴定', route: '/egg-query' },
  { label: '家园信息', route: '/home' },
] as const;
const features = [
  { label: '异色蛋收集', route: '/shiny-eggs', icon: require('../../../assets/shiny-eggs/3029.png') },
  { label: '炫彩统计', route: '/glass-stats', icon: require('../../../assets/dashboard/310050.png') },
  { label: '可繁殖查询', route: '/breed-results', icon: require('../../../assets/dashboard/102103.png') },
  { label: '蛋体型', route: '/size-guide', icon: require('../../../assets/medals/huge.png') },
  { label: '玩家名片', route: '/player-card', icon: require('../../../assets/dashboard/106006.png') },
  { label: '公告活动', route: '/news', icon: require('../../../assets/dashboard/162004.png') },
  { label: '兑换码', route: '/redeem-codes', icon: require('../../../assets/dashboard/310057.png') },
  { label: '商人记录', route: '/merchant-history', icon: require('../../../assets/dashboard/100255.png') },
] as const;

const goodIcons: Record<string, number> = {
  国王球: require('../../../assets/dashboard/100255.png'),
  棱镜球: require('../../../assets/dashboard/100286.png'),
  炫彩精灵蛋: require('../../../assets/dashboard/310050.png'),
  炫彩蛋: require('../../../assets/dashboard/310050.png'),
  随机异色蛋礼包: require('../../../assets/dashboard/100011.png'),
};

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
  if (!value && !fetchedAt) return '数据来自远行日历 lkmerchant.online';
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

function MerchantItemCard({ item, index, big }: { item: MerchantGood; index: number; big: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const [failedImage, setFailedImage] = useState<string>();
  // 与远行商人提醒共用同一套稀有商品匹配（含「炫彩精灵蛋」等带后缀的名字）。
  const bundledIcon = goodIcons[item.name];
  const highlighted = matchWatchedGoods([item]).keywords.length > 0;
  return (
    <EntranceView delay={Math.min(index, 8) * 45} dy={8}>
      <View style={[styles.merchantItem, big && styles.merchantItemBig, highlighted && styles.merchantItemHighlight]}>
        <View style={[styles.merchantImageBox, big && styles.merchantImageBoxBig]}>
          {bundledIcon ? (
            <Image source={bundledIcon} resizeMode="contain" style={[styles.merchantImage, big && styles.merchantImageBig]} />
          ) : item.image && item.image !== failedImage ? (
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
function DashboardHeading({ title }: { title: string }) {
  const styles = useThemedStyles(makeStyles);
  return <View style={styles.heading}>
    <View style={styles.marker} />
    <Text accessibilityRole="header" style={styles.headingText}>{title}</Text>
  </View>;
}

export default function DashboardScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors, dark } = useTheme();
  const surface = dark ? colors.surface : palette.paper;
  const {
    merchant, merchantBusy, merchantError, merchantSettled, refreshMerchant,
  } = useDashboardData();
  const { settings: alertSettings } = useMerchantAlert();
  const merchantClosed = isMerchantClosed();
  const goodsCount = merchant?.goods.length ?? 0;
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
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={merchantBusy} onRefresh={() => void refreshMerchant(true)} tintColor={colors.primary} colors={[colors.primary]} />}>
        <View style={styles.hero}>
          <Image accessible={false} source={scenes} resizeMode="stretch" style={styles.heroArt} />
          <View pointerEvents="none" style={styles.fade}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="shopFade" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor={surface} stopOpacity={0} />
                  <Stop offset="70%" stopColor={surface} stopOpacity={0.88} />
                  <Stop offset="100%" stopColor={surface} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#shopFade)" />
            </Svg>
          </View>
          <Text accessibilityRole="header" style={styles.appTitle}>洛克助手</Text>
        </View>
        <View style={styles.merchantPanel}>
          <View style={styles.merchantHeading}>
            <View style={styles.merchantTitleLine}>
              <Text style={styles.merchantTitle}>远行商人</Text>
              <View style={[styles.openPill, merchant?.isOpen && styles.openPillOn]}>
                <View style={[styles.openDot, merchant?.isOpen && styles.openDotOn]} />
                <Text style={[styles.openText, merchant?.isOpen && !merchantClosed && styles.openTextOn]}>{merchantClosed ? '休息中' : merchant?.isOpen ? '营业中' : merchantBusy ? '查询中' : '营业状态未知'}</Text>
              </View>
            </View>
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
              disabled={merchantBusy || merchantClosed}
              accessibilityState={{ disabled: merchantBusy || merchantClosed }}
              style={styles.refreshButton}>
              {merchantBusy ? <ActivityIndicator size="small" color={colors.primary} /> : <RefreshIcon size={17} />}
            </Pressable>
          </View>
          {merchantClosed ? (
            <View style={styles.merchantEmpty}>
              <Text style={styles.mutedText}>远行商人休息中，每天 08:00 开市。</Text>
            </View>
          ) : goodsCount ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.goodsList}>
              {merchant!.goods.map((item, index) => <MerchantItemCard key={`${item.category}-${item.name}-${index}`} item={item} index={index} big={bigGoods} />)}
            </ScrollView>
          ) : merchantBusy || !merchantSettled ? (
            <MerchantSkeletonRow big />
          ) : merchantError ? (
            <View style={styles.merchantEmpty}>
              <Text style={styles.mutedText}>{merchantError}</Text>
              <Pressable onPress={() => void refreshMerchant(true)}><Text style={styles.retryText}>重试</Text></Pressable>
            </View>
          ) : (
            <View style={styles.merchantEmpty}>
              <Text style={styles.mutedText}>当前没有可展示的在售商品</Text>
            </View>
          )}
          {goodsCount && merchantError ? <Text style={styles.mutedText}>{merchantError}</Text> : null}
          <MerchantFooter
            nextRefreshAt={merchantClosed ? undefined : merchant?.nextRefreshAt}
            updatedAt={merchant?.updatedAt}
            fetchedAt={merchant?.fetchedAt}
          />
        </View>

        <DashboardHeading title="精灵工具" />
        <View style={styles.shortcuts}>
          {shortcuts.map(({ label, route }, index) => (
            <PressableScale key={route} outerStyle={styles.shortcutSlot} style={styles.shortcut}
              accessibilityRole="button" accessibilityLabel={`打开${label}`} onPress={() => router.push(route)}>
              <Image accessible={false} source={scenes} resizeMode="stretch"
                style={[styles.shortcutArt, index === 1 ? styles.rightArt : styles.meadow]} />
              {route === '/egg-query' && <>
                <Image accessible={false} source={require('../../../assets/shiny-eggs/3382.png')} resizeMode="contain" style={styles.backEgg} />
                <Image accessible={false} source={require('../../../assets/shiny-eggs/3011.png')} resizeMode="contain" style={styles.frontEgg} />
              </>}
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.shortcutLabel}>{label}</Text>
            </PressableScale>
          ))}
        </View>
        <DashboardHeading title="收藏与查询" />
        <View style={styles.featureGrid}>
          {features.map(({ label, route, icon }) => (
            <PressableScale key={route} outerStyle={styles.featureSlot} style={styles.featureTile}
              accessibilityRole="button" accessibilityLabel={`打开${label}`} onPress={() => router.push(route)}>
              <View style={styles.featureFrame}>
                <Image accessible={false} source={icon} resizeMode="contain" style={styles.featureIcon} />
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.featureLabel}>{label}</Text>
            </PressableScale>
          ))}
        </View>
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  scrollContent: { flexGrow: 1, paddingHorizontal: 12, paddingBottom: 18, backgroundColor: t.dark ? t.colors.surface : palette.paper },
  // 上半张为商人街景，下半张左右分别为查蛋和家园。
  hero: { marginHorizontal: -12, aspectRatio: 3.7, maxHeight: 190, overflow: 'hidden', justifyContent: 'center' },
  heroArt: { position: 'absolute', width: '100%', height: '202%', top: 0, opacity: t.dark ? 0.5 : 1 },
  fade: { position: 'absolute', bottom: 0, width: '100%', height: '44%' },
  appTitle: { marginLeft: 14, marginBottom: 18, fontSize: 24, fontWeight: '900', color: t.dark ? palette.white : palette.glassInk },
  merchantPanel: { marginTop: -12, paddingHorizontal: 2, paddingBottom: 5, borderBottomColor: t.colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  merchantHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  merchantTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  merchantTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  openPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.colors.surfaceMuted, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  openPillOn: { backgroundColor: t.colors.mint },
  openDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: t.colors.subtle },
  openDotOn: { backgroundColor: t.colors.green },
  openText: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  openTextOn: { color: t.colors.greenDark, fontWeight: '800' },
  refreshButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', marginLeft: 3 },
  bellButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', marginLeft: 3 },
  bellDot: { position: 'absolute', top: 5, right: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.gold },
  goodsList: { flexGrow: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, paddingVertical: 4 },
  merchantSkeleton: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, paddingVertical: 4 },
  merchantItem: { width: 52, minHeight: 48, borderRadius: radius.sm, backgroundColor: 'transparent', borderWidth: 1, borderColor: t.colors.cardGlassBorder, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 1 },
  merchantItemBig: { width: 66, minHeight: 54 },
  merchantItemHighlight: { borderWidth: 1.5, borderColor: t.colors.gold },
  merchantImageBox: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  merchantImageBoxBig: { width: 26, height: 26 },
  merchantImage: { width: 22, height: 22 },
  merchantImageBig: { width: 26, height: 26 },
  merchantFallback: { color: t.colors.primary, fontSize: 15 },
  merchantItemName: { color: t.colors.ink, fontSize: 12, lineHeight: 15, fontWeight: '700', textAlign: 'center', marginTop: 3 },
  merchantItemNameHighlight: { color: t.colors.goldDark },
  merchantEmpty: { minHeight: 44, gap: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 },
  mutedText: { color: t.colors.muted, fontSize: font.label, textAlign: 'center', lineHeight: 16 },
  retryText: { color: t.colors.primaryDark, fontSize: font.meta, fontWeight: '800', padding: 3 },
  merchantFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 2 },
  countdownPill: { overflow: 'hidden', borderRadius: radius.pill, color: t.dark ? palette.eggLight : palette.eggAccent, paddingVertical: 3, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  updateText: { color: t.colors.muted, fontSize: font.caption, flex: 1, textAlign: 'right' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10, marginBottom: 5 },
  marker: { width: 4, height: 16, borderRadius: 2, backgroundColor: t.dark ? palette.eggLight : palette.jade },
  headingText: { color: t.colors.ink, fontSize: 16, fontWeight: '900' },
  shortcuts: { flexDirection: 'row', gap: 10 },
  shortcutSlot: { flex: 1 },
  shortcut: { aspectRatio: 2.5, maxHeight: 106, borderRadius: 11, justifyContent: 'center', overflow: 'hidden' },
  shortcutArt: { position: 'absolute', width: '201%', height: '235%', bottom: 0, left: 0, opacity: t.dark ? 0.65 : 1 },
  rightArt: { left: '-101%' },
  // 只取左侧草地作为背景，蛋的形状和花纹使用图鉴原图。
  meadow: { width: '410%', height: '224%' },
  backEgg: { position: 'absolute', right: '18%', bottom: '12%', width: '29%', height: '72%', transform: [{ rotate: '-32deg' }] },
  frontEgg: { position: 'absolute', right: '1%', bottom: '6%', width: '34%', height: '88%' },
  shortcutLabel: { width: '48%', marginLeft: 9, marginBottom: 4, color: palette.night, fontSize: 16, fontWeight: '900' },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 7 },
  featureSlot: { width: '20%' },
  featureTile: { alignItems: 'center', paddingHorizontal: 1 },
  featureFrame: {
    width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: t.colors.cardGlassBorder,
    backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center',
  },
  featureIcon: { width: 34, height: 34 },
  featureLabel: { color: t.colors.ink, fontSize: 12, fontWeight: '700', marginTop: 3, textAlign: 'center' },
});
