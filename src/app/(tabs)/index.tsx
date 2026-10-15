import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { HomeFeatureIcon, Page, PageHeader, Panel, SectionTitle } from '../../components/ui';
import { EggQueryPanel } from '../../components/EggQueryPanel';
import { useDashboardData } from '../../context/AppContext';
import { MerchantGood } from '../../rocom';
import { colors } from '../../theme';
import { CachedImage } from '../../components/CachedImage';
import { EntranceView, PressableScale, Skeleton, beginEntrance } from '../../components/motion';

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

function MerchantItemCard({ item, index }: { item: MerchantGood; index: number }) {
  const [failedImage, setFailedImage] = useState<string>();
  const highlighted = HIGHLIGHT_GOODS.some((name) => item.name.includes(name));
  return (
    <EntranceView delay={Math.min(index, 8) * 45} dy={8}>
      <View style={[styles.merchantItem, highlighted && styles.merchantItemHighlight]}>
        <View style={styles.merchantImageBox}>
          {item.image && item.image !== failedImage ? (
            <CachedImage source={{ uri: item.image }} style={styles.merchantImage} onError={() => setFailedImage(item.image)} />
          ) : (
            <Text style={styles.merchantFallback}>✦</Text>
          )}
        </View>
        <Text style={[styles.merchantItemName, highlighted && styles.merchantItemNameHighlight]} numberOfLines={2}>{item.name}</Text>
      </View>
    </EntranceView>
  );
}

function HomeFeatureTile() {
  return (
    <PressableScale
      style={styles.featureTile}
      accessibilityRole="button"
      accessibilityLabel="打开家园信息"
      onPress={() => router.push('/home')}>
      <View style={styles.featureIcon}>
        <HomeFeatureIcon size={26} />
      </View>
      <Text numberOfLines={1} style={styles.featureLabel}>家园信息</Text>
    </PressableScale>
  );
}

function BreedFeatureTile() {
  return (
    <PressableScale style={styles.featureTile} accessibilityRole="button" accessibilityLabel="打开可繁殖精灵查询" onPress={() => router.push('/breed-results')}>
      <View style={[styles.featureIcon, styles.featureIconMint]}>
        <Svg width={27} height={27} viewBox="0 0 24 24">
          <Path d="M12 5.5c1.5-2.5 5.2-1.8 5.2 1.1 2.9-.4 4.4 3.4 1.9 5.1 2.1 2.1-.2 5.3-2.8 3.8-.8 2.9-4.8 2.9-5.6 0-2.6 1.5-4.9-1.7-2.8-3.8-2.5-1.7-1-5.5 1.9-5.1C9.8 3.7 11.3 3 12 5.5Z" fill="none" stroke={colors.greenDark} strokeWidth={1.6} />
          <Path d="M12 8.5v7M8.5 12h7" fill="none" stroke={colors.greenDark} strokeWidth={1.6} strokeLinecap="round" />
        </Svg>
      </View>
      <Text numberOfLines={1} style={styles.featureLabel}>可繁殖查询</Text>
    </PressableScale>
  );
}

function SceneFeatureTile() {
  return (
    <PressableScale style={styles.featureTile} accessibilityRole="button" accessibilityLabel="打开家园场景详情" onPress={() => router.push('/home-scene')}>
      <View style={[styles.featureIcon, styles.featureIconMint]}>
        <Svg width={26} height={26} viewBox="0 0 24 24">
          <Path d="M4 19.5 12 4l8 15.5M7.2 14h9.6M8.8 10h6.4M5.4 18h13.2" fill="none" stroke={colors.greenDark} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M12 4v15.5" fill="none" stroke={colors.greenDark} strokeWidth={1.3} strokeDasharray="2 2" />
        </Svg>
      </View>
      <Text numberOfLines={1} style={styles.featureLabel}>场景详情</Text>
    </PressableScale>
  );
}

function MerchantSkeletonRow() {
  return (
    <View style={styles.merchantSkeleton}>
      {[0, 1, 2, 3].map((key) => (
        <View key={key} style={styles.merchantItem}>
          <Skeleton width={24} height={24} borderRadius={6} />
          <Skeleton width={34} height={8} borderRadius={4} style={{ marginTop: 6 }} />
        </View>
      ))}
    </View>
  );
}

export default function DashboardScreen() {
  const {
    apiKeyConfigured, merchant, merchantBusy, merchantError, refreshMerchant,
  } = useDashboardData();
  const goodsCount = merchant?.goods.length ?? 0;
  const prevGoodsCount = useRef(0);

  useEffect(() => {
    // 商品从无到有时打开进场动画窗口；已有商品的刷新不重播。
    if (goodsCount > 0 && prevGoodsCount.current === 0) beginEntrance();
    prevGoodsCount.current = goodsCount;
  }, [goodsCount]);

  return (
    <Page>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <PageHeader title="洛克家园" />
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Panel style={styles.merchantPanel}>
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
                accessibilityLabel="刷新远行商人商品"
                onPress={() => void refreshMerchant(true)}
                disabled={merchantBusy}
                style={styles.refreshButton}>
                {merchantBusy ? <ActivityIndicator size="small" color={colors.primary} /> : (
                  <Svg width={18} height={18} viewBox="0 0 24 24">
                    <Path d="M20 7v5h-5M19.5 11a7.5 7.5 0 1 0-1.8 6.1" fill="none" stroke={colors.primaryDark} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                )}
              </Pressable>
            </View>
            {goodsCount ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.goodsList}>
                {merchant!.goods.map((item, index) => <MerchantItemCard key={`${item.category}-${item.name}-${index}`} item={item} index={index} />)}
              </ScrollView>
            ) : merchantBusy ? (
              <MerchantSkeletonRow />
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
              <HomeFeatureTile />
              <SceneFeatureTile />
              <PressableScale style={styles.featureTile} accessibilityRole="button" accessibilityLabel="打开世界信息" onPress={() => router.push('/world')}>
                <View style={[styles.featureIcon, styles.featureIconLilac]}>
                  <Svg width={26} height={26} viewBox="0 0 24 24">
                    <Path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2c5 5 5 15 0 20-5-5-5-15 0-20Z" fill="none" stroke={colors.lilacText} strokeWidth={1.7} />
                  </Svg>
                </View>
                <Text numberOfLines={1} style={styles.featureLabel}>世界信息</Text>
              </PressableScale>
              <BreedFeatureTile />
              <PressableScale style={styles.featureTile} accessibilityRole="button" accessibilityLabel="打开异色蛋收集" onPress={() => router.push('/shiny-eggs')}>
                <View style={styles.featureIcon}>
                  <Image source={require('../../../assets/shiny-eggs/3011.png')} style={{ width: 33, height: 33 }} resizeMode="contain" />
                </View>
                <Text numberOfLines={1} style={styles.featureLabel}>异色蛋收集</Text>
              </PressableScale>
              <PressableScale style={styles.featureTile} accessibilityRole="button" accessibilityLabel="打开炫彩统计" onPress={() => router.push('/glass-stats')}>
                <View style={[styles.featureIcon, styles.featureIconCream]}>
                  <Image source={require('../../../assets/collection/glass.png')} style={{ width: 32, height: 32 }} resizeMode="contain" />
                </View>
                <Text numberOfLines={1} style={styles.featureLabel}>炫彩统计</Text>
              </PressableScale>
              <PressableScale style={styles.featureTile} accessibilityRole="button" accessibilityLabel="打开公告与活动" onPress={() => router.push('/news')}>
                <View style={[styles.featureIcon, styles.featureIconLilac]}>
                  <Svg width={26} height={26} viewBox="0 0 24 24">
                    <Path d="M4 10v4a1.5 1.5 0 0 0 1.5 1.5H7l4.5 3.2V6.3L7 9.5H5.5A1.5 1.5 0 0 0 4 11Zm11.5-3.4a6 6 0 0 1 0 10.8M17.8 4.4a10 10 0 0 1 0 15.2" fill="none" stroke={colors.lilacText} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </View>
                <Text numberOfLines={1} style={styles.featureLabel}>公告活动</Text>
              </PressableScale>
            </View>
          </Panel>

          <EggQueryPanel onSuccess={() => router.push('/egg-results')} />

        </ScrollView>
      </KeyboardAvoidingView>
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 11, paddingTop: 4, paddingBottom: 12, gap: 10 },
  merchantPanel: { padding: 10, borderRadius: 18 },
  merchantHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  merchantTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  merchantTitle: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  openPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceMuted, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 3 },
  openPillOn: { backgroundColor: colors.mint },
  openDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.subtle },
  openDotOn: { backgroundColor: colors.green },
  openText: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  openTextOn: { color: colors.greenDark, fontWeight: '800' },
  refreshButton: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center', marginLeft: 7 },
  goodsList: { flexGrow: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingTop: 4, paddingBottom: 3 },
  merchantSkeleton: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingTop: 4, paddingBottom: 3 },
  merchantItem: { width: 50, minHeight: 54, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 3 },
  merchantItemHighlight: { backgroundColor: colors.cream, borderWidth: 1.5, borderColor: colors.gold },
  merchantImageBox: { width: 25, height: 25, alignItems: 'center', justifyContent: 'center' },
  merchantImage: { width: 24, height: 24 },
  merchantFallback: { color: colors.primary, fontSize: 20 },
  merchantItemName: { color: colors.ink, fontSize: 9, lineHeight: 11, fontWeight: '800', textAlign: 'center', marginTop: 2 },
  merchantItemNameHighlight: { color: colors.goldDark },
  merchantEmpty: { minHeight: 66, gap: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 },
  mutedText: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 16 },
  retryText: { color: colors.primaryDark, fontSize: 12, fontWeight: '800', padding: 3 },
  merchantFoot: { borderTopWidth: 1, borderTopColor: colors.lineSoft, paddingTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  countdownPill: { overflow: 'hidden', borderRadius: 99, color: colors.primaryDark, backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 4, fontSize: 9, fontWeight: '800', fontVariant: ['tabular-nums'] },
  updateText: { color: colors.subtle, fontSize: 9, flex: 1, textAlign: 'right' },
  featuresPanel: { padding: 12 },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, columnGap: 14, rowGap: 10 },
  featureTile: { width: 46, alignItems: 'center', minHeight: 54 },
  featureIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryPale, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  featureIconMint: { backgroundColor: colors.mint, borderColor: colors.mintBorder },
  featureIconLilac: { backgroundColor: colors.lilac, borderColor: colors.primaryBorder },
  featureIconCream: { backgroundColor: colors.cream, borderColor: colors.goldBorder },
  featureLabel: { color: colors.ink, fontSize: 9, fontWeight: '800', marginTop: 3, textAlign: 'center' },
});
