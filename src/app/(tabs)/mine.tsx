import React, { useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { router } from 'expo-router';
import { ActionButton, ChevronRight, HomeFeatureIcon, Page, PageHeader, Panel, SectionTitle } from '../../components/ui';
import { GlassIcon, NewsIcon, BackupIcon } from '../../components/icons';
import { CaptureUpdateDot } from '../../components/CaptureFolder';
import { useLocalProfile } from '../../hooks/useLocalProfile';
import { prismBallSummary, type PrismBallSummary } from '../../local-profile';
import { collectionColors, font, radius, Theme, useTheme, useThemedStyles } from '../../theme';
import { CachedImage } from '../../components/CachedImage';
import { FadeInView, PressableScale } from '../../components/motion';

function openAccounts() {
  router.push('/accounts');
}

function openSnapshot() {
  router.push('/profile-snapshot');
}

function PrismBallPanel({ prism }: { prism: PrismBallSummary | null }) {
  const styles = useThemedStyles(makeStyles);
  const { colors, dark } = useTheme();
  return (
    <Panel style={styles.prismPanel}>
      <View style={styles.prismMain}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="prismGlow" x1="0%" y1="0%" x2="100%" y2="30%">
                <Stop offset="0%" stopColor={dark ? colors.lilacBorder : collectionColors.lavender} />
                <Stop offset="50%" stopColor={colors.tileBlue} />
                <Stop offset="100%" stopColor={colors.card} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#prismGlow)" />
          </Svg>
        </View>
        <View style={styles.prismArt}>
          <Image accessible={false} source={require('../../../assets/dashboard/100286.png')} style={styles.prismIcon} resizeMode="contain" />
          <Svg width={72} height={72} style={StyleSheet.absoluteFill} viewBox="0 0 72 72">
            <Path d="M60 2Q61 9 67 10Q61 11 60 18Q59 11 53 10Q59 9 60 2Z" fill={colors.gold} />
            <Path d="M9 42Q10 47 14 48Q10 49 9 54Q8 49 4 48Q8 47 9 42Z" fill={colors.lilacText} />
          </Svg>
        </View>
        <View style={styles.prismSummary}>
          <Text accessibilityRole="header" style={styles.prismTitle}>棱镜球</Text>
          {prism ? (
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.prismTotal}>
              {prism.total.toLocaleString()}<Text style={styles.prismUnit}> 个</Text>
            </Text>
          ) : <Text style={styles.hint}>更新档案后显示背包数量</Text>}
        </View>
        {prism && (
          <View style={styles.prismBreakdown}>
            {[
              { label: '已有', count: prism.owned },
              { label: '可做', count: prism.craftable },
              { label: '分光水晶', count: prism.crystal },
            ].map(item => (
              <View key={item.label} style={styles.prismRow}>
                <Text style={styles.prismLabel}>{item.label}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.prismValue}>{item.count.toLocaleString()}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
      {prism && prism.seasonalTotal > 0 && (
        <View style={styles.seasons}>
          <View style={[styles.season, styles.seasonTotal]}>
            <Text style={styles.seasonLabel}>赛季款</Text>
            <Text style={[styles.prismValue, styles.seasonCount]}>{prism.seasonalTotal}</Text>
          </View>
          {prism.seasonal.map(season => (
            <View key={season.name} style={styles.season}>
              <Text style={styles.seasonLabel}>{season.label}</Text>
              <Text style={styles.prismValue}>{season.count}</Text>
            </View>
          ))}
        </View>
      )}
    </Panel>
  );
}

export default function MineScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { profile: current, uid, loading, error, reload } = useLocalProfile();
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const avatar = current?.avatarId && current.avatarId !== failedAvatar
    ? `https://wegame.shallow.ink/api/v1/resources/wiki/assets/profile/avatar/${encodeURIComponent(current.avatarId)}.png`
    : undefined;
  const stats = [
    { kind: 'shining' as const, label: '异色', value: current?.shiningCount, source: require('../../../assets/collection/shining.png'), tint: colors.primaryPale, color: colors.primaryDark },
    { kind: 'glass' as const, label: '炫彩', value: current?.glassCount, source: require('../../../assets/collection/glass.png'), tint: colors.cream, color: colors.goldDark },
  ];

  return (
    <Page>
      <PageHeader title="我的" onSettings={() => router.push('/settings')} compactSettings />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading && !current ? <Panel style={styles.empty}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.uid}>正在读取本地档案…</Text>
        </Panel> : uid ? <FadeInView style={styles.profileStack}>
          <Panel style={styles.identityPanel}>
            <View style={styles.identityRow}>
              <View style={styles.avatar}>
                {avatar ? <CachedImage source={{ uri: avatar }} style={styles.avatarImage} onError={() => setFailedAvatar(current?.avatarId)} />
                  : <Svg width={29} height={29} viewBox="0 0 24 24">
                    <Circle cx={12} cy={7.5} r={3.8} fill="none" stroke={colors.primary} strokeWidth={1.8} />
                    <Path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2" fill="none" stroke={colors.primary} strokeWidth={1.8} strokeLinecap="round" />
                  </Svg>}
              </View>
              <View style={styles.identityText}>
                <Text style={styles.name} numberOfLines={2}>{current?.name || (current ? '我的洛克档案' : '待导入档案')}</Text>
                <PressableScale accessibilityRole="button" accessibilityLabel={`UID ${uid}，切换账号`} onPress={openAccounts} hitSlop={5} style={styles.switchRow}>
                  <Text style={styles.uid}>UID {uid}</Text>
                  <Text style={styles.switchLabel}>切换</Text>
                </PressableScale>
              </View>
              <View>
                <ActionButton title={current ? '更新' : '导入档案'} onPress={openSnapshot} compact />
                <CaptureUpdateDot key={uid} uid={uid} capturedAt={current?.capturedAt} />
              </View>
            </View>
            {current ? <View style={styles.identityStats}>
              {[
                { label: '角色等级', value: current.level === undefined ? '—' : `Lv.${current.level}` },
                { label: '世界等级', value: current.worldLevel ?? '—' },
                { label: '持有精灵', value: current.petCount === undefined ? '—' : `${current.petCount} 只` },
              ].map((item, index) => <View key={item.label} style={[styles.identityStat, index > 0 && styles.identityStatDivider]}>
                <Text style={styles.identityStatValue}>{item.value}</Text>
                <Text style={styles.identityStatLabel}>{item.label}</Text>
              </View>)}
            </View> : <Text style={styles.pending}>导入当前账号的抓包文件后显示角色和图鉴数据。</Text>}
          </Panel>

          {current && <Panel>
            <View style={styles.handbook}>
              <SectionTitle title="精灵图鉴" />
              <Text style={styles.collected}>{(current.handbookCount ?? current.handbookNos?.length)?.toLocaleString() ?? '—'}</Text>
              <Text style={styles.identityStatLabel}>已收集</Text>
            </View>
            <View style={styles.variantRow}>
              {stats.map((stat) => <View key={stat.kind}
                style={[styles.stat, { backgroundColor: stat.tint }]}>
                <View style={styles.variantGroup}>
                  <Image source={stat.source} style={styles.variantIcon} resizeMode="contain" />
                  <Text style={[styles.variantLabel, { color: stat.color }]}>{stat.label}</Text>
                </View>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.statValue, { color: stat.color }]}>{stat.value === undefined ? '—' : stat.value.toLocaleString()}</Text>
              </View>)}
            </View>
          </Panel>}

          {current && <PrismBallPanel prism={prismBallSummary(current)} />}
        </FadeInView> : <Panel variant="hero" style={styles.empty}>
          <Text style={styles.name}>{error ? '无法读取本地档案' : '添加我的洛克账号'}</Text>
          {!error && <Text style={styles.hint}>添加游戏 UID 后，可查询家园、查看排名和导入该账号的档案。</Text>}
          <ActionButton title={error ? '重试' : '添加账号'} onPress={error ? () => void reload() : openAccounts} />
        </Panel>}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Panel>
          <SectionTitle title="常用功能" />
          <PressableScale accessibilityRole="button" accessibilityLabel="打开炫彩统计" onPress={() => router.push('/glass-stats')} style={styles.homeLink}>
            <View style={[styles.homeIcon, styles.homeIconCream]}><GlassIcon size={22} /></View>
            <View style={styles.linkText}><Text style={styles.linkTitle}>炫彩统计</Text><Text style={styles.linkNote}>查看常规、赛季和隐藏色卡</Text></View>
            <ChevronRight size={17} />
          </PressableScale>
          <PressableScale accessibilityRole="button" accessibilityLabel="打开家园信息" onPress={() => router.push('/home')} style={styles.homeLink}>
            <View style={styles.homeIcon}><HomeFeatureIcon size={22} /></View>
            <View style={styles.linkText}><Text style={styles.linkTitle}>家园信息</Text><Text style={styles.linkNote}>查看精灵尺寸、性格和生蛋状态</Text></View>
            <ChevronRight size={17} />
          </PressableScale>
          <PressableScale accessibilityRole="button" accessibilityLabel="打开公告与活动" onPress={() => router.push('/news')} style={styles.homeLink}>
            <View style={[styles.homeIcon, styles.homeIconLilac]}><NewsIcon size={22} /></View>
            <View style={styles.linkText}><Text style={styles.linkTitle}>公告与活动</Text><Text style={styles.linkNote}>官方公告、限时活动与奖励一览</Text></View>
            <ChevronRight size={17} />
          </PressableScale>
          <PressableScale accessibilityRole="button" accessibilityLabel="打开数据导入导出" onPress={() => router.push('/backup')} style={styles.homeLink}>
            <View style={[styles.homeIcon, styles.homeIconLilac]}><BackupIcon size={22} /></View>
            <View style={styles.linkText}><Text style={styles.linkTitle}>数据导入导出</Text><Text style={styles.linkNote}>异色蛋与炫彩记录备份、迁移到其他设备</Text></View>
            <ChevronRight size={17} />
          </PressableScale>
        </Panel>
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  scrollContent: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12, gap: 10 },
  profileStack: { gap: 10 },
  identityPanel: { padding: 0, overflow: 'hidden' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 11, backgroundColor: t.colors.primaryPale },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.primaryBorder, alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: 42, height: 42, borderRadius: 21 },
  identityText: { flex: 1 },
  name: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  uid: { color: t.colors.muted, fontSize: font.label, marginTop: 4 },
  identityStats: { flexDirection: 'row', paddingVertical: 10 },
  identityStat: { flex: 1, alignItems: 'center', gap: 3 },
  identityStatDivider: { borderLeftWidth: 1, borderLeftColor: t.colors.line },
  identityStatValue: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  identityStatLabel: { color: t.colors.muted, fontSize: font.label },
  empty: { gap: 10, padding: 16 },
  hint: { color: t.colors.inkSoft, fontSize: font.body, lineHeight: 20 },
  switchRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, minHeight: 32 },
  switchLabel: { color: t.colors.primaryDark, fontSize: font.meta, fontWeight: '800', marginTop: 4 },
  pending: { color: t.colors.muted, fontSize: font.meta, padding: 12, lineHeight: 18 },
  handbook: { flexDirection: 'row', gap: 6, minHeight: 40, alignItems: 'center', marginBottom: 7 },
  collected: { marginLeft: 'auto', color: t.colors.primaryDark, fontSize: font.hero, fontWeight: '900', fontVariant: ['tabular-nums'] },
  prismPanel: { padding: 0, overflow: 'hidden', borderColor: t.colors.lilacBorder },
  prismMain: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 16, paddingVertical: 10, gap: 8 },
  prismArt: { width: 72, height: 72 },
  prismIcon: { width: '100%', height: '100%' },
  prismSummary: { flex: 1, gap: 3 },
  prismTitle: { fontSize: font.subtitle, fontWeight: '800', color: t.colors.ink },
  prismTotal: { color: t.dark ? collectionColors.glassLight : collectionColors.indigo, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  prismUnit: { fontSize: font.meta, fontWeight: '600', color: t.colors.lilacText },
  prismBreakdown: { width: '44%', borderLeftWidth: 1, borderLeftColor: t.colors.lilacBorder, paddingLeft: 14, gap: 4 },
  prismRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  prismLabel: { color: t.colors.inkSoft, fontSize: font.meta },
  prismValue: { flexShrink: 1, color: t.colors.ink, fontWeight: '800', fontSize: font.body, fontVariant: ['tabular-nums'] },
  seasons: { flexDirection: 'row', paddingVertical: 9, paddingHorizontal: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.colors.lilacBorder },
  season: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  seasonTotal: { flex: 1.25, borderRightWidth: 1, borderRightColor: t.colors.lilacBorder },
  seasonLabel: { color: t.colors.muted, fontSize: font.label },
  seasonCount: { color: t.dark ? collectionColors.glassLight : collectionColors.indigo },
  variantRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  stat: { flex: 1, minHeight: 48, borderRadius: radius.sm, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 3 },
  variantGroup: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  variantIcon: { width: 21, height: 21 },
  variantLabel: { fontSize: font.meta, fontWeight: '700' },
  statValue: { flex: 1, minWidth: 0, fontSize: 17, fontWeight: '900', textAlign: 'right' },
  error: { color: t.colors.red, fontSize: font.label, lineHeight: 16, marginTop: 8 },
  homeLink: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, marginTop: 3, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.line },
  homeIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: t.colors.tileBlue, borderWidth: 1, borderColor: t.colors.tileBlueBorder, alignItems: 'center', justifyContent: 'center' },
  homeIconCream: { backgroundColor: t.colors.cream, borderColor: t.colors.goldBorder },
  homeIconLilac: { backgroundColor: t.colors.lilac, borderColor: t.colors.lilacBorder },
  linkText: { flex: 1 },
  linkTitle: { color: t.colors.ink, fontSize: font.body, fontWeight: '800' },
  linkNote: { color: t.colors.muted, fontSize: font.caption, marginTop: 4 },
});
