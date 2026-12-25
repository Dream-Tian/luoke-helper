import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import { ActionButton, AppTabBar, HomeFeatureIcon, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { formatProfileTime, useLocalProfile } from '../hooks/useLocalProfile';
import { useHomeData } from '../context/AppContext';
import type { PetDetail, PetMedal } from '../rocom';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { CachedImage } from '../components/CachedImage';
import { EntranceView } from '../components/motion';

const tutorialSteps = [
  '先在游戏里进入自己的家园，再到「我的 → 更新」导入档案。',
  '已经导入过同一份文件时，点「读取最新」，预览后再确认更新。',
  '这里保留上次的家园记录。精灵旁的「已有蛋」表示记录时有蛋。',
];

function heightText(value: number | undefined): string {
  return value === undefined ? '—' : `${(value / 100).toFixed(2)} m`;
}

function weightText(value: number | undefined): string {
  return value === undefined ? '—' : `${value.toFixed(3).replace(/\.?0+$/, '')} kg`;
}

function percentText(value: number | undefined): string {
  return value === undefined ? '—' : `${value.toFixed(2).replace(/\.?0+$/, '')}%`;
}

const medalIcons: Record<PetMedal, ImageSourcePropType> = {
  大块头: require('../../assets/medals/huge.png'),
  小不点: require('../../assets/medals/mini.png'),
  婉转声: require('../../assets/medals/high.png'),
  粗嗓门: require('../../assets/medals/low.png'),
};

function hasEgg(pet: PetDetail) {
  return pet.gender !== '雄性' && (pet.haveEgg === true || pet.eggStatus === 'available');
}

function PetAvatar({ image: primary, fallbackImage, baseId, full = false }: Pick<PetDetail, 'image' | 'fallbackImage' | 'baseId'> & { full?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const numericId = Number(baseId || 0);
  const assetId = numericId > 0 && numericId < 3000 ? numericId + 3000 : numericId;
  const image = [primary, fallbackImage, assetId > 0 ? `https://game.gtimg.cn/images/rocom/rocodata/jingling/${assetId}/icon.png` : '']
    .find((url) => url && !failedImages.includes(url));
  return (
    <View style={[styles.avatarFrame, full && styles.avatarFrameFull]}>
      {image ? <CachedImage source={{ uri: image }} style={[styles.avatar, full && styles.avatarFull]} onError={() => setFailedImages((failed) => [...failed, image])} /> : <Text style={styles.avatarFallback}>✦</Text>}
    </View>
  );
}

function PetCard({ pet, compact }: { pet: PetDetail; compact: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const voice = pet.voiceDb == null ? '—' : `${pet.voiceDb} dB`;
  const medalsUnknown = !pet.sizeMedalKnown || !pet.voiceMedalKnown;
  const showBadges = hasEgg(pet) || (pet.medals?.length ?? 0) > 0 || medalsUnknown;
  const facts = [
    { label: '声音', value: voice, color: styles.factVoice.backgroundColor, percent: pet.voicePercent },
    { label: '身高', value: heightText(pet.heightCm), color: styles.factHeight.backgroundColor, percent: pet.heightPercent },
    { label: '体重', value: weightText(pet.weightKg), color: styles.factWeight.backgroundColor, percent: pet.weightPercent },
  ];

  return (
    <View style={[styles.petCard, !compact && styles.petCardFull]}>
      <View style={styles.petTop}>
        <PetAvatar image={pet.image} fallbackImage={pet.fallbackImage} baseId={pet.baseId} full={!compact} />
        <View style={styles.petTitleBlock}>
          <Text style={[styles.petName, !compact && styles.petNameFull]} numberOfLines={compact ? 1 : undefined}>{pet.name}</Text>
          <Text style={[styles.petSubTitle, !compact && styles.petSubTitleFull]} numberOfLines={compact ? 1 : undefined}>
            {[pet.gender, pet.level !== undefined ? `Lv.${String(pet.level)}` : undefined, pet.variant].filter(Boolean).join(' · ') || '家园精灵'}
          </Text>
          <Text style={styles.compactNature} numberOfLines={compact ? 1 : undefined}>
            性格 · {pet.natureName || '未知'}{!compact && pet.natureEffect ? ` · ${pet.natureEffect}` : ''}
          </Text>
        </View>
      </View>
      {showBadges ? (
        <View style={styles.badgeRow}>
          {hasEgg(pet) ? <Text style={styles.eggBadge}>已有蛋</Text> : null}
          {pet.medals?.map((medal) => {
            const gold = medal === '大块头' || medal === '婉转声';
            return <View key={medal} style={[styles.medalBadge, gold ? styles.medalBadgeGold : styles.medalBadgeBlue]}><Image source={medalIcons[medal]} style={styles.medalIcon} resizeMode="contain" /><Text style={[styles.medalBadgeText, !gold && styles.medalBadgeTextBlue]}>{medal}</Text></View>;
          })}
          {medalsUnknown ? <Text style={styles.metadataUnknown}>{!pet.sizeMedalKnown && !pet.voiceMedalKnown ? '奖牌未知' : !pet.sizeMedalKnown ? '尺寸奖牌未知' : '声音奖牌未知'}</Text> : null}
        </View>
      ) : null}
      <Text style={[styles.eggGroupLine, !compact && styles.eggGroupLineFull]}><Text style={styles.metadataLabel}>蛋组 · </Text>{pet.eggGroups === undefined ? '未知' : pet.eggGroups.join(' / ') || '未发现'}</Text>
      <View style={styles.petFacts}>
        {facts.map((fact) => (
          <View key={fact.label} style={[styles.petFact, !compact && styles.petFactFull, { backgroundColor: fact.color }]}>
            <Text style={[styles.factLabel, !compact && styles.factLabelFull]}>{fact.label}</Text>
            <Text style={[styles.factValue, !compact && styles.factValueFull]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{fact.value}</Text>
            <Text style={[styles.factPercent, fact.percent === undefined && styles.metadataUnknown]}>{percentText(fact.percent)}</Text>
          </View>
        ))}
      </View>
      <View style={[styles.attributeRow, compact && styles.attributeRowCompact]}>
        {pet.attributePoints === undefined ? <Text style={styles.metadataUnknown}>三围加点 · 未知</Text> : pet.attributePoints.length ? pet.attributePoints.map((point) => <View key={point} style={styles.attributeChip}><Text style={styles.attributeChipText} numberOfLines={1}>{point}</Text></View>) : <Text style={styles.metadataUnknown}>三围加点 · 无加点</Text>}
      </View>
    </View>
  );
}

// 按档案对象隔离图鉴补充结果和手动查询，换账号后不会混用。
function HomeContent() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { uid, homeResult, homeBusy, homeError, queryHomeData, enrichHomePets } = useHomeData();
  const { profile, loading, error } = useLocalProfile();
  const [compact, setCompact] = useState(true);
  const [manual, setManual] = useState<{ uid: string; profile: typeof profile }>();
  const [enriched, setEnriched] = useState<{ source: PetDetail[]; details: PetDetail[] }>();
  const local = profile?.home;
  const localPets = local?.pets;

  useEffect(() => {
    if (!localPets?.length || enriched?.source === localPets) return;
    let active = true;
    // 先展示档案原始数据。图鉴只补充物种资料，不改变家园成员或蛋状态。
    void enrichHomePets(localPets).then(details => {
      if (active) setEnriched({ source: localPets, details });
    }).catch(() => { /* 图鉴不可用时继续展示本机记录。 */ });
    return () => { active = false; };
  }, [enrichHomePets, enriched?.source, localPets]);

  const queryBoundHome = async () => {
    if (await queryHomeData()) setManual({ uid, profile });
  };
  const requested = manual?.uid === uid && manual.profile === profile;
  const canShowCache = !local && !error && (!profile || profile.uid === uid);
  const bound = homeResult?.uid === uid && homeResult.pets.length > 0
    && homeResult.pets.length >= (homeResult.home.residentPets?.length ?? 0)
    && (requested || canShowCache) ? homeResult : null;
  const pets = bound?.pets ?? (enriched && enriched.source === localPets ? enriched.details : localPets);
  const shownUid = bound?.uid ?? profile?.uid;
  const homeName = bound ? bound.home.homeName : local?.homeName;
  const eggCount = pets?.filter(hasEgg).length ?? 0;

  if (loading) return <Panel style={styles.promptPanel}><ActivityIndicator color={colors.primary} /></Panel>;

  if (!uid) return <Panel style={styles.promptPanel}>
    <Text style={styles.promptTitle}>{error || '请先添加游戏账号'}</Text>
    <ActionButton title="账号管理" onPress={() => router.push('/accounts')} />
  </Panel>;

  return (
    <>
      <Panel style={styles.permissionRow}>
        <View style={styles.permissionCopy}>
          <Text style={styles.permissionTitle}>当前账号 · UID {uid}</Text>
          <Text style={styles.permissionNote}>在线查询不会修改本机档案。</Text>
        </View>
        {bound && !canShowCache ? (
          <ActionButton title="返回本机" tone="soft" compact onPress={() => setManual(undefined)} />
        ) : (
          <ActionButton title={homeBusy ? '查询中…' : '手动查询'} tone="soft" compact disabled={homeBusy} onPress={() => void queryBoundHome()} />
        )}
      </Panel>
      {homeError ? <Text accessibilityRole="alert" style={styles.errorText}>{homeError}</Text> : null}
      {pets ? (
        <>
          <Panel style={styles.homeSummary}>
            <View style={styles.summaryAccent}>
              <Text style={styles.summaryHomeName}>{homeName || `${shownUid} 的家园`}</Text>
              <Text style={styles.summaryMeta}>{bound ? '查询记录' : '本机档案'} · UID {shownUid}</Text>
              {!bound && local ? <Text style={styles.summaryMeta}>{formatProfileTime(local.capturedAt)}</Text> : null}
            </View>
            <View style={styles.countBoxes}>
              {eggCount > 0 ? <View style={styles.countBox}><Text style={styles.countValue}>{eggCount}</Text><Text style={styles.countLabel}>已有蛋</Text></View> : null}
              <View style={styles.countBox}><Text style={styles.countValue}>{pets.length}</Text><Text style={styles.countLabel}>已放置</Text></View>
            </View>
          </Panel>
          <Panel style={styles.petListPanel}>
            <SectionTitle title="家园精灵" action={<ActionButton title="更新档案" compact tone="soft" onPress={() => router.push('/profile-snapshot')} />} />
            {!local ? <Text style={styles.tutorialNote}>当前显示上次查询记录。已导入过的文件可在「更新档案」中点「读取最新」并确认。</Text> : null}
            {pets.length > 0 ? (
              <>
                <View style={styles.modeRow}>
                  <Text style={styles.modeHint}>展示模式</Text>
                  <View style={styles.segment}>
                    <Pressable accessibilityRole="button" accessibilityState={{ selected: !compact }} onPress={() => setCompact(false)} style={[styles.segmentButton, !compact && styles.segmentActive]}>
                      <Text style={[styles.segmentText, !compact && styles.segmentTextActive]}>完整</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityState={{ selected: compact }} onPress={() => setCompact(true)} style={[styles.segmentButton, compact && styles.segmentActive]}>
                      <Text style={[styles.segmentText, compact && styles.segmentTextActive]}>简洁</Text>
                    </Pressable>
                  </View>
                </View>
                <View style={styles.petGrid}>
                  {pets.map((pet, index) => (
                    <EntranceView key={`${shownUid}-${pet.petGid ?? pet.baseId}-${index}`} delay={Math.min(index, 10) * 40} style={{ width: compact ? '49%' : '100%' }}>
                      <PetCard pet={pet} compact={compact} />
                    </EntranceView>
                  ))}
                </View>
              </>
            ) : <View style={styles.emptyState}><Text style={styles.emptyText}>家园里暂未放置精灵</Text></View>}
          </Panel>
        </>
      ) : (
        <Panel style={styles.promptPanel}>
          <View style={styles.promptIcon}><HomeFeatureIcon size={36} /></View>
          <Text style={styles.promptTitle}>{error || '还没有家园记录'}</Text>
          <Text style={styles.promptText}>在游戏里进入自己的家园后，点「更新档案」。已导入过同一份文件时，点「读取最新」并确认更新。</Text>
          <ActionButton title="更新档案" onPress={() => router.push('/profile-snapshot')} />
        </Panel>
      )}
    </>
  );
}

export default function HomeInfoScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { ready } = useHomeData();
  const [tutorialOpen, setTutorialOpen] = useState(false);

  return (
    <Page>
      <PageHeader title="家园信息" back />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Panel style={styles.tutorialPanel}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: tutorialOpen }} onPress={() => setTutorialOpen((open) => !open)} style={styles.tutorialHeader}>
            <View style={styles.tutorialTitleWrap}>
              <View style={styles.tutorialIcon}><HomeFeatureIcon size={22} /></View>
              <View style={styles.tutorialHeadingCopy}><Text style={styles.tutorialTitle}>使用教程</Text><Text style={styles.tutorialSubtitle}>家园资料随本机档案更新</Text></View>
            </View>
            <Text style={styles.tutorialToggle}>{tutorialOpen ? '收起' : '展开'}</Text>
          </Pressable>
          {tutorialOpen ? (
            <View style={styles.tutorialBody}>
              <Text style={styles.tutorialSection}>更新家园资料</Text>
              {tutorialSteps.map((step, index) => <View key={step} style={styles.tutorialStepRow}><View style={styles.stepNumberCircle}><Text style={styles.stepNumber}>{index + 1}</Text></View><Text style={styles.tutorialStep}>{step}</Text></View>)}
              <View style={styles.medalGuide}>
                <Text style={styles.medalGuideTitle}>奖牌判断</Text>
                <Text style={styles.medalGuideText}>大块头：身高、体重百分比均 ≥ 98%，同时达到当前形态的判断线。</Text>
                <Text style={styles.medalGuideText}>小不点：身高、体重百分比均 ≤ 2%，同时达到当前形态的判断线。</Text>
                <Text style={styles.medalGuideText}>粗嗓门：声音百分比 ≤ 2%，声音值 ≤ -96 dB。</Text>
                <Text style={styles.medalGuideText}>婉转声：声音百分比 ≥ 98%，声音值 ≥ 96 dB。</Text>
              </View>
              <Text style={styles.tutorialNote}>百分比表示在当前形态数值范围中的位置。奖牌为条件判断提示，领取状态以游戏为准；缺少数据时显示未知。</Text>
            </View>
          ) : null}
        </Panel>
        {!ready ? <ActivityIndicator color={colors.primary} /> : <HomeContent />}
      </ScrollView>
      <AppTabBar />
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  scrollContent: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12, gap: 8 },
  tutorialPanel: { padding: 0, overflow: 'hidden' },
  tutorialHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 13, paddingVertical: 10, backgroundColor: t.colors.primaryPale },
  tutorialTitleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  tutorialHeadingCopy: { flex: 1 },
  tutorialIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: t.colors.card, borderWidth: 1, borderColor: t.colors.primaryBorder, alignItems: 'center', justifyContent: 'center' },
  tutorialTitle: { color: t.colors.primaryDark, fontSize: font.body, fontWeight: '900' },
  tutorialSubtitle: { color: t.colors.muted, fontSize: font.caption, marginTop: 2 },
  tutorialToggle: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '800' },
  tutorialBody: { padding: 13 },
  tutorialSection: { color: t.colors.primaryDark, fontSize: font.subtitle, fontWeight: '900', marginBottom: 7 },
  tutorialStepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 5 },
  tutorialStep: { flex: 1, color: t.colors.inkSoft, fontSize: font.label, lineHeight: 17 },
  stepNumberCircle: { width: 18, height: 18, borderRadius: 9, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center' },
  stepNumber: { color: t.colors.onPrimary, fontSize: font.caption, fontWeight: '900' },
  medalGuide: { backgroundColor: t.colors.cream, borderWidth: 1, borderColor: t.colors.goldBorder, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 8, marginTop: 4 },
  medalGuideTitle: { color: t.colors.goldDark, fontSize: font.body, fontWeight: '900', marginBottom: 4 },
  medalGuideText: { color: t.colors.inkSoft, fontSize: font.caption, lineHeight: 16 },
  tutorialNote: { color: t.colors.muted, fontSize: font.caption, lineHeight: 14, marginTop: 8 },
  permissionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  permissionCopy: { flex: 1 },
  permissionTitle: { color: t.colors.ink, fontSize: font.body, fontWeight: '800' },
  permissionNote: { color: t.colors.muted, fontSize: font.caption, lineHeight: 13, marginTop: 3 },
  errorText: { color: t.colors.red, fontSize: font.label, lineHeight: 16, marginTop: 8 },
  homeSummary: { padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  summaryAccent: { flex: 1, borderLeftWidth: 3, borderLeftColor: t.colors.primary, paddingLeft: 9 },
  summaryHomeName: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  summaryMeta: { color: t.colors.muted, fontSize: font.caption, marginTop: 3 },
  countBoxes: { flexDirection: 'row', gap: 6 },
  countBox: { minWidth: 55, backgroundColor: t.colors.primaryPale, borderRadius: radius.sm, paddingVertical: 7, paddingHorizontal: 8, alignItems: 'center' },
  countValue: { color: t.colors.primaryDark, fontSize: font.subtitle, fontWeight: '900' },
  countLabel: { color: t.colors.muted, fontSize: font.caption, marginTop: 1 },
  petListPanel: { padding: 10 },
  modeRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 9, marginBottom: 2, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.lineSoft, borderRadius: radius.sm, paddingHorizontal: 8 },
  modeHint: { flex: 1, color: t.colors.muted, fontSize: font.caption },
  segment: { flexDirection: 'row', backgroundColor: t.colors.surfaceMuted, borderRadius: radius.pill, padding: 2 },
  segmentButton: { minWidth: 55, minHeight: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9 },
  segmentActive: { backgroundColor: t.colors.primary },
  segmentText: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  segmentTextActive: { color: t.colors.onPrimary, fontWeight: '900' },
  petGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', rowGap: 8, marginTop: 5 },
  petCard: { width: '100%', borderRadius: radius.sm, backgroundColor: t.colors.surface, overflow: 'hidden', padding: 7 },
  petCardFull: { padding: 8 },
  petTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  avatarFrame: { width: 41, height: 41, borderRadius: radius.sm, borderWidth: 1, borderColor: t.colors.line, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 37, height: 37 },
  avatarFrameFull: { width: 44, height: 44 },
  avatarFull: { width: 40, height: 40 },
  avatarFallback: { color: t.colors.primary, fontSize: 22, fontWeight: '900' },
  petTitleBlock: { flex: 1, minWidth: 0 },
  petName: { color: t.colors.ink, fontSize: font.body, fontWeight: '900' },
  petNameFull: { fontSize: 14 },
  petSubTitle: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '700', marginTop: 3 },
  petSubTitleFull: { fontSize: font.caption, lineHeight: 13 },
  compactNature: { color: t.colors.primaryDark, fontSize: font.caption, marginTop: 3 },
  petFacts: { flexDirection: 'row', gap: 4, marginTop: 6 },
  petFact: { flex: 1, minHeight: 47, borderRadius: radius.xs, paddingHorizontal: 4, paddingVertical: 5, justifyContent: 'center' },
  petFactFull: { minHeight: 44, paddingHorizontal: 7, paddingVertical: 5 },
  factVoice: { backgroundColor: t.colors.primaryPale },
  factHeight: { backgroundColor: t.colors.mint },
  factWeight: { backgroundColor: t.colors.cream },
  factLabel: { color: t.colors.muted, fontSize: font.caption },
  factLabelFull: { fontSize: font.caption },
  factValue: { color: t.colors.ink, fontSize: font.caption, fontWeight: '900', marginTop: 4 },
  factValueFull: { fontSize: 13 },
  factPercent: { color: t.colors.greenDark, fontSize: font.caption, fontWeight: '700', marginTop: 3 },
  eggBadge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: t.colors.mint, color: t.colors.primaryDark, fontSize: font.label, fontWeight: '800' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  medalBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 3 },
  medalIcon: { width: 22, height: 22 },
  medalBadgeGold: { backgroundColor: t.colors.cream, borderWidth: 1, borderColor: t.colors.goldBorder },
  medalBadgeBlue: { backgroundColor: t.colors.lilac, borderWidth: 1, borderColor: t.colors.primaryBorder },
  medalBadgeText: { color: t.colors.goldDark, fontSize: font.caption, fontWeight: '900' },
  medalBadgeTextBlue: { color: t.colors.lilacText },
  metadataUnknown: { color: t.colors.muted, fontSize: font.caption },
  metadataLabel: { color: t.colors.muted, fontWeight: '500' },
  eggGroupLine: { color: t.colors.inkSoft, fontSize: font.caption, lineHeight: 14, fontWeight: '700', marginTop: 4 },
  eggGroupLineFull: { fontSize: font.caption, lineHeight: 14 },
  attributeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 6 },
  attributeRowCompact: { flexWrap: 'nowrap', gap: 3 },
  attributeChip: { backgroundColor: t.colors.mint, borderRadius: radius.pill, paddingHorizontal: 4, paddingVertical: 2 },
  attributeChipText: { color: t.colors.greenDark, fontSize: font.caption, fontWeight: '900' },
  emptyState: { alignItems: 'center', paddingVertical: 22 },
  emptyText: { color: t.colors.muted, fontSize: font.label, marginTop: 7 },
  promptPanel: { alignItems: 'center', padding: 20, gap: 6 },
  promptIcon: { width: 54, height: 54, borderRadius: radius.md, backgroundColor: t.colors.primaryPale, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center' },
  promptTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  promptText: { color: t.colors.muted, fontSize: font.label, lineHeight: 16, textAlign: 'center', marginBottom: 5 },
});
