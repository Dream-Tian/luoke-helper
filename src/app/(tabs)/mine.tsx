import React, { useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { router } from 'expo-router';
import { ActionButton, ChevronRight, HomeFeatureIcon, Page, PageHeader, Panel, SectionTitle } from '../../components/ui';
import { GlassIcon, NewsIcon, BackupIcon } from '../../components/icons';
import { useHomeData } from '../../context/AppContext';
import { useLocalProfile } from '../../hooks/useLocalProfile';
import { prismBallSummary } from '../../local-profile';
import { font, radius, Theme, useTheme, useThemedStyles } from '../../theme';
import { CachedImage } from '../../components/CachedImage';
import { FadeInView, PressableScale } from '../../components/motion';

function HomeUidSettings() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { ready, uid, bindUid, homeError } = useHomeData();
  const [editingUid, setEditingUid] = useState(false);
  const [uidDraft, setUidDraft] = useState('');
  const [uidFocused, setUidFocused] = useState(false);
  const [bindingBusy, setBindingBusy] = useState(false);
  const bind = async () => {
    setBindingBusy(true);
    const ok = await bindUid(uidDraft);
    setBindingBusy(false);
    if (ok) setEditingUid(false);
  };
  return (
    <Panel>
      <SectionTitle title="家园查询 UID" action={
        <ActionButton compact tone="soft" title={editingUid ? '取消' : uid ? '更换 UID' : '绑定 UID'}
          disabled={!ready || bindingBusy}
          onPress={() => { setUidDraft(''); setEditingUid(!editingUid); }} />
      } />
      <Text style={styles.uid}>{uid ? `当前绑定 ${uid}` : '暂未绑定'} · 与本地档案分开管理</Text>
      {editingUid && <>
        <View style={styles.inputRow}>
          <TextInput
            style={[styles.input, uidFocused && styles.inputFocused]}
            value={uidDraft}
            onChangeText={(text) => setUidDraft(text.replace(/\D/g, '').slice(0, 12))}
            onFocus={() => setUidFocused(true)}
            onBlur={() => setUidFocused(false)}
            placeholder="输入家园查询 UID"
            placeholderTextColor={colors.subtle}
            keyboardType="number-pad"
            accessibilityLabel="绑定家园查询 UID"
            editable={!bindingBusy}
          />
          <ActionButton title={bindingBusy ? '绑定中…' : '确认绑定'} compact onPress={() => void bind()} disabled={!ready || !uidDraft || bindingBusy} />
        </View>
        {homeError ? <Text accessibilityRole="alert" style={styles.error}>{homeError}</Text> : null}
      </>}
    </Panel>
  );
}

function openSnapshot() {
  router.push('/profile-snapshot');
}

export default function MineScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { profile: current, loading, error } = useLocalProfile();
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const avatar = current?.avatarId && current.avatarId !== failedAvatar
    ? `https://wegame.shallow.ink/api/v1/resources/wiki/assets/profile/avatar/${encodeURIComponent(current.avatarId)}.png`
    : undefined;
  const prism = prismBallSummary(current);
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
        </Panel> : current ? <FadeInView style={styles.profileStack}>
          <Panel style={styles.identityPanel}>
            <View style={styles.identityRow}>
              <View style={styles.avatar}>
                {avatar ? <CachedImage source={{ uri: avatar }} style={styles.avatarImage} onError={() => setFailedAvatar(current.avatarId)} />
                  : <Svg width={29} height={29} viewBox="0 0 24 24">
                    <Circle cx={12} cy={7.5} r={3.8} fill="none" stroke={colors.primary} strokeWidth={1.8} />
                    <Path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2" fill="none" stroke={colors.primary} strokeWidth={1.8} strokeLinecap="round" />
                  </Svg>}
              </View>
              <View style={styles.identityText}>
                <Text style={styles.name} numberOfLines={2}>{current.name || '我的洛克档案'}</Text>
                <Text style={styles.uid}>UID {current.uid}</Text>
              </View>
              <ActionButton title="抓包更新" onPress={openSnapshot} compact />
            </View>
            <View style={styles.identityStats}>
              {[
                { label: '角色等级', value: current.level === undefined ? '—' : `Lv.${current.level}` },
                { label: '世界等级', value: current.worldLevel ?? '—' },
                { label: '持有精灵', value: current.petCount === undefined ? '—' : `${current.petCount} 只` },
              ].map((item, index) => <View key={item.label} style={[styles.identityStat, index > 0 && styles.identityStatDivider]}>
                <Text style={styles.identityStatValue}>{item.value}</Text>
                <Text style={styles.identityStatLabel}>{item.label}</Text>
              </View>)}
            </View>
          </Panel>

          <Panel>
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
          </Panel>

          <Panel>
            <View style={styles.prismHead}>
              <View style={styles.prismIconWrap}>
                <Image source={require('../../../assets/dashboard/100286.png')} style={styles.prismIcon} resizeMode="contain" />
              </View>
              <SectionTitle title="棱镜球" />
              {prism ? <Text style={styles.prismTotal}><Text style={styles.prismTotalValue}>{prism.total}</Text> 个</Text> : null}
            </View>
            {prism ? (
              <>
                <View style={styles.variantRow}>
                  <View style={[styles.stat, { backgroundColor: colors.primaryPale }]}>
                    <Text style={[styles.variantLabel, { color: colors.primaryDark }]}>已有</Text>
                    <Text style={[styles.statValue, { color: colors.primaryDark }]}>{prism.owned}</Text>
                  </View>
                  <View style={[styles.stat, { backgroundColor: colors.cream }]}>
                    <Text style={[styles.variantLabel, { color: colors.goldDark }]}>可做</Text>
                    <Text style={[styles.statValue, { color: colors.goldDark }]}>{prism.craftable}</Text>
                  </View>
                </View>
                <Text style={styles.prismDetail}>
                  分光水晶 {prism.crystal.toLocaleString()} 个{prism.seasonalTotal > 0 ? ` · 赛季款 ${prism.seasonalTotal} 个` : ''}
                </Text>
                {prism.seasonalTotal > 0 ? (
                  <Text style={styles.prismSeason}>
                    {prism.seasonal.map((season) => `${season.label} ${season.count}`).join(' · ')}
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.hint}>这份本地档案还没有背包数据，抓包更新后会显示棱镜球数量。</Text>
            )}
          </Panel>
        </FadeInView> : <Panel variant="hero" style={styles.empty}>
          <Text style={styles.name}>{error ? '无法读取本地档案' : '导入我的洛克档案'}</Text>
          <Text style={styles.hint}>选择游戏抓包文件，预览角色资料、图鉴、异色蛋和炫彩统计，再确认更新。</Text>
          <ActionButton title="导入抓包文件" onPress={openSnapshot} />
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
        <HomeUidSettings />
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
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  input: { flex: 1, minHeight: 42, paddingHorizontal: 10, borderWidth: 1, borderColor: t.colors.line, borderRadius: radius.sm, backgroundColor: t.colors.surface, color: t.colors.ink, fontSize: font.body },
  inputFocused: { borderColor: t.colors.primary, backgroundColor: t.colors.card },
  handbook: { flexDirection: 'row', gap: 6, minHeight: 40, alignItems: 'center', marginBottom: 7 },
  collected: { marginLeft: 'auto', color: t.colors.primaryDark, fontSize: font.hero, fontWeight: '900', fontVariant: ['tabular-nums'] },
  prismHead: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 36 },
  prismIconWrap: { width: 34, height: 34, borderRadius: 10, backgroundColor: t.colors.cream, borderWidth: 1, borderColor: t.colors.goldBorder, alignItems: 'center', justifyContent: 'center' },
  prismIcon: { width: 28, height: 28 },
  prismTotal: { marginLeft: 'auto', color: t.colors.primaryDark, fontSize: font.body, fontWeight: '800' },
  prismTotalValue: { color: t.colors.primaryDark, fontSize: font.hero, fontWeight: '900', fontVariant: ['tabular-nums'] },
  prismDetail: { color: t.colors.inkSoft, fontSize: font.label, marginTop: 8, lineHeight: 18 },
  prismSeason: { color: t.colors.muted, fontSize: font.label, lineHeight: 18, marginTop: 3 },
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
