import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { router } from 'expo-router';
import { ActionButton, ChevronRight, HomeFeatureIcon, Page, PageHeader, Panel, SectionTitle } from '../../components/ui';
import { GlassIcon, NewsIcon, RefreshIcon, BackupIcon } from '../../components/icons';
import { useHomeData, useProfileData } from '../../context/AppContext';
import { font, radius, Theme, useTheme, useThemedStyles } from '../../theme';
import { CachedImage } from '../../components/CachedImage';
import { PressableScale } from '../../components/motion';

export default function MineScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { ready, uid, bindUid, homeError } = useHomeData();
  const { profile, profileBusy, profileError, refreshProfile } = useProfileData();
  const [editingUid, setEditingUid] = useState(false);
  const [uidDraft, setUidDraft] = useState('');
  const [uidFocused, setUidFocused] = useState(false);
  const [bindingBusy, setBindingBusy] = useState(false);
  const current = profile?.uid === uid ? profile : null;

  useEffect(() => {
    if (!ready || !uid) return;
    void refreshProfile();
    const timer = setInterval(() => void refreshProfile(), 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [ready, uid, refreshProfile]);

  const bind = async () => {
    setBindingBusy(true);
    const ok = await bindUid(uidDraft);
    setBindingBusy(false);
    if (ok) setEditingUid(false);
  };
  const stats = [
    { kind: 'shining' as const, label: '异色', value: current?.shiningCount, source: require('../../../assets/collection/shining.png'), tint: colors.primaryPale, color: colors.primaryDark, offsetY: -1 },
    { kind: 'glass' as const, label: '炫彩', value: current?.glassCount, source: require('../../../assets/collection/glass.png'), tint: colors.cream, color: colors.goldDark, offsetY: 1 },
  ];

  return (
    <Page>
      <PageHeader title="我的" onSettings={() => router.push('/settings')} compactSettings />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Panel style={styles.identityPanel}>
          <View style={styles.identityRow}>
            <View style={styles.avatar}>
              {current?.avatarUrl ? <CachedImage source={{ uri: current.avatarUrl }} style={styles.avatarImage} /> : null}
              {!current?.avatarUrl ? <Svg width={29} height={29} viewBox="0 0 24 24">
                <Circle cx={12} cy={7.5} r={3.8} fill="none" stroke={colors.primary} strokeWidth={1.8} />
                <Path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2" fill="none" stroke={colors.primary} strokeWidth={1.8} strokeLinecap="round" />
              </Svg> : null}
            </View>
            <View style={styles.identityText}>
              <Text style={styles.name}>{current?.name || (uid ? '我的洛克档案' : '绑定游戏 UID')}</Text>
              <Text style={styles.uid}>{uid ? `UID ${uid}` : '绑定后自动读取角色与收集统计'}</Text>
            </View>
            {uid ? <Pressable accessibilityRole="button" accessibilityLabel="更换 UID" onPress={() => { setUidDraft(''); setEditingUid(true); }} style={styles.changeButton}><Text style={styles.changeText}>更换 UID</Text></Pressable> : null}
          </View>
          {uid ? <View style={styles.identityStats}>
            {[
              { label: '等级', value: current?.level === undefined ? '—' : `Lv.${current.level}` },
              { label: '世界等级', value: current?.worldLevel === undefined ? '—' : String(current.worldLevel) },
              { label: '状态', value: current?.online === undefined ? '—' : current.online ? '在线' : '离线' },
            ].map((item, index) => <View key={item.label} style={[styles.identityStat, index > 0 && styles.identityStatDivider]}>
              <Text style={styles.identityStatValue}>{item.value}</Text>
              <Text style={styles.identityStatLabel}>{item.label}</Text>
            </View>)}
          </View> : null}
          {!uid || editingUid ? (
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, uidFocused && styles.inputFocused]}
                value={uidDraft}
                onChangeText={(text) => setUidDraft(text.replace(/\D/g, '').slice(0, 12))}
                onFocus={() => setUidFocused(true)}
                onBlur={() => setUidFocused(false)}
                placeholder="输入游戏 UID"
                placeholderTextColor={colors.subtle}
                keyboardType="number-pad"
                accessibilityLabel="绑定游戏 UID"
                editable={!bindingBusy}
              />
              <ActionButton title={bindingBusy ? '绑定中…' : '绑定'} compact onPress={() => void bind()} disabled={!ready || !uidDraft || bindingBusy} />
              {uid ? <ActionButton title="取消" compact tone="quiet" onPress={() => setEditingUid(false)} disabled={bindingBusy} /> : null}
            </View>
          ) : null}
          {(!uid || editingUid) && homeError ? <Text accessibilityRole="alert" style={styles.error}>{homeError}</Text> : null}
        </Panel>

        <Panel>
          <View style={styles.statsHeading}>
            <View style={styles.statsTitle}>
              <Image source={require('../../../assets/collection/handbook.png')} style={styles.handbookTitleIcon} resizeMode="contain" />
              <SectionTitle title="精灵图鉴" />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="刷新我的档案" disabled={!uid || profileBusy} onPress={() => void refreshProfile(true)} style={styles.refreshButton}>
              <View style={styles.refreshCircle}>
                {profileBusy ? <ActivityIndicator size="small" color={colors.primary} /> : <RefreshIcon size={16} />}
              </View>
            </Pressable>
          </View>
          <View style={styles.collectionOverview}>
            <View accessible accessibilityLabel="图鉴收集进度；未收集明细暂不可用" style={[styles.collectionBadgeOuter, styles.collectionBadge]}>
              <View style={styles.collectionBadgeArt}>
                <Image source={require('../../../assets/collection/collection-badge.png')} style={styles.collectionBadgeImage} resizeMode="contain" />
                <View style={styles.collectionBadgeValueSlot}>
                  <Text adjustsFontSizeToFit numberOfLines={1} style={styles.collectionBadgeValue}>{current?.handbookCount === undefined ? '—/—' : `${current.handbookCount.toLocaleString()}/${current.handbookTotal === undefined ? '—' : current.handbookTotal.toLocaleString()}`}</Text>
                </View>
                <View style={styles.collectionBadgeCaptionSlot}>
                  <Text adjustsFontSizeToFit numberOfLines={1} style={styles.collectionBadgeCaption}>图鉴收集</Text>
                </View>
              </View>
            </View>
            <View style={styles.statsColumn}>
              {stats.map((stat) => <Pressable key={stat.kind} accessibilityRole="button" accessibilityLabel={`查看${stat.label}精灵`}
                onPress={() => router.push({ pathname: '/collection', params: { kind: stat.kind } })}
                style={[styles.stat, { backgroundColor: stat.tint }]}>
                <View style={styles.variantGroup}>
                  <Image source={stat.source} style={[styles.variantIcon, { transform: [{ translateY: stat.offsetY }] }]} resizeMode="contain" />
                  <Text style={[styles.variantLabel, { color: stat.color }]}>{stat.label}</Text>
                </View>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.statValue, { color: stat.color }]}>{stat.value === undefined ? '—' : stat.value.toLocaleString()}</Text>
                <ChevronRight size={13} />
              </Pressable>)}
            </View>
          </View>
          <Text style={styles.notice}>未收集明细暂不可用，可查看异色和炫彩列表。</Text>
          {profileError ? <Text accessibilityRole="alert" style={styles.error}>{profileError}</Text> : null}
          {current?.notice ? <Text style={styles.notice}>{current.notice}</Text> : null}
        </Panel>

        <Panel>
          <SectionTitle title="常用功能" />
          <PressableScale accessibilityRole="button" accessibilityLabel="打开炫彩统计" onPress={() => router.push('/glass-stats')} style={styles.homeLink}>
            <View style={[styles.homeIcon, styles.homeIconCream]}><GlassIcon size={22} /></View>
            <View style={styles.linkText}><Text style={styles.linkTitle}>炫彩统计</Text><Text style={styles.linkNote}>查看账号精灵、重复项与变异构成</Text></View>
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
  identityPanel: { padding: 0, overflow: 'hidden' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 11, backgroundColor: t.colors.primaryPale },
  avatar: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.primaryBorder, alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: 36, height: 36, borderRadius: 10 },
  identityText: { flex: 1 },
  name: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  uid: { color: t.colors.muted, fontSize: font.label, marginTop: 4 },
  identityStats: { flexDirection: 'row', paddingVertical: 10 },
  identityStat: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 },
  identityStatDivider: { borderLeftWidth: 1, borderLeftColor: t.colors.line },
  identityStatValue: { color: t.colors.ink, fontSize: font.body, fontWeight: '900' },
  identityStatLabel: { color: t.colors.muted, fontSize: font.caption },
  changeButton: { paddingHorizontal: 10, minHeight: 32, borderRadius: radius.sm, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.primaryBorder, alignItems: 'center', justifyContent: 'center' },
  changeText: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '800' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 13, paddingTop: 4 },
  input: { flex: 1, minHeight: 42, paddingHorizontal: 10, borderWidth: 1, borderColor: t.colors.line, borderRadius: radius.sm, backgroundColor: t.colors.surface, color: t.colors.ink, fontSize: font.body },
  inputFocused: { borderColor: t.colors.primary, backgroundColor: t.colors.card },
  statsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statsTitle: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  handbookTitleIcon: { width: 27, height: 27 },
  refreshButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  refreshCircle: { width: 30, height: 30, borderRadius: 15, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  collectionOverview: { flexDirection: 'row', gap: 10, marginTop: 6, alignItems: 'stretch' },
  collectionBadgeOuter: { flex: 1.35 },
  collectionBadge: { height: 98, borderRadius: radius.md, backgroundColor: t.colors.cream, borderWidth: 1, borderColor: t.colors.goldBorder, alignItems: 'center', justifyContent: 'center', padding: 4 },
  collectionBadgeArt: { width: 101, height: 101 * 243 / 274, maxWidth: '100%' },
  collectionBadgeImage: { position: 'absolute', width: '100%', height: '100%' },
  collectionBadgeValueSlot: { position: 'absolute', top: '24%', height: '24%', left: '25%', width: '50%', justifyContent: 'center' },
  collectionBadgeValue: { color: t.colors.ink, fontSize: 14, fontWeight: '900', lineHeight: 18, textAlign: 'center', includeFontPadding: false },
  collectionBadgeCaptionSlot: { position: 'absolute', top: '60%', height: '22%', left: '12%', width: '76%', justifyContent: 'center' },
  collectionBadgeCaption: { color: '#ffffff', fontSize: font.caption, fontWeight: '900', lineHeight: 14, textAlign: 'center', includeFontPadding: false },
  statsColumn: { flex: 1.5, flexDirection: 'column', gap: 6 },
  stat: { flex: 1, minWidth: 0, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, gap: 8 },
  variantGroup: { width: 58, height: 36 },
  variantIcon: { width: 36, height: 36 },
  variantLabel: { position: 'absolute', right: 0, bottom: 0, fontSize: font.caption, lineHeight: 12, fontWeight: '700' },
  statValue: { flex: 1, minWidth: 0, fontSize: 21, fontWeight: '900', textAlign: 'right' },
  error: { color: t.colors.red, fontSize: font.label, lineHeight: 16, marginTop: 8 },
  notice: { color: t.colors.goldDark, fontSize: font.caption, lineHeight: 15, marginTop: 8 },
  homeLink: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, marginTop: 7 },
  homeIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: t.colors.tileBlue, borderWidth: 1, borderColor: t.colors.tileBlueBorder, alignItems: 'center', justifyContent: 'center' },
  homeIconCream: { backgroundColor: t.colors.cream, borderColor: t.colors.goldBorder },
  homeIconLilac: { backgroundColor: t.colors.lilac, borderColor: t.colors.lilacBorder },
  linkText: { flex: 1 },
  linkTitle: { color: t.colors.ink, fontSize: font.body, fontWeight: '800' },
  linkNote: { color: t.colors.muted, fontSize: font.caption, marginTop: 4 },
});
