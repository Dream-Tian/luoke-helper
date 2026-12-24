import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import { ActionButton, AppTabBar, HomeFeatureIcon, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { RefreshIcon } from '../components/icons';
import { useHomeData } from '../context/AppContext';
import { HomeEggState, homeEggStatusText, PetDetail, PetMedal } from '../rocom';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { CachedImage } from '../components/CachedImage';
import { EntranceView, Skeleton, beginEntrance } from '../components/motion';

const tutorialSteps = [
  '在“我的”页面绑定游戏 UID，打开家园查询后自动读取。',
  '让目标玩家保持游戏在线，再刷新查询完整个体资料。',
  '蛋状态区分已有蛋、正在生蛋和没有蛋；完整模式补充性格效果。',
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

function EggStatus({ pet, gender, now, compact = false }: { pet: HomeEggState; gender?: string; now: number; compact?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  if (gender === '雄性') return null;
  const status = homeEggStatusText(pet, now);
  return (
    <View style={[styles.eggStatus, compact && styles.eggStatusCompact, status.ready && styles.eggStatusReady]}>
      <Text numberOfLines={2} style={[styles.eggStatusLabel, compact && styles.eggStatusLabelCompact, status.ready && styles.eggReady]}>{status.label}</Text>
      {status.note ? <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.eggStatusNote}>{status.note}</Text> : null}
    </View>
  );
}

function PetAvatar({ image: primary, fallbackImage, baseId, full = false, small = false }: Pick<PetDetail, 'image' | 'fallbackImage' | 'baseId'> & { full?: boolean; small?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const numericId = Number(baseId || 0);
  const assetId = numericId > 0 && numericId < 3000 ? numericId + 3000 : numericId;
  const image = [primary, fallbackImage, assetId > 0 ? `https://game.gtimg.cn/images/rocom/rocodata/jingling/${assetId}/icon.png` : '']
    .find((url) => url && !failedImages.includes(url));
  return (
    <View style={[styles.avatarFrame, full && styles.avatarFrameFull, small && styles.avatarFrameSmall]}>
      {image ? <CachedImage source={{ uri: image }} style={[styles.avatar, full && styles.avatarFull, small && styles.avatarSmall]} onError={() => setFailedImages((failed) => [...failed, image])} /> : <Text style={styles.avatarFallback}>✦</Text>}
    </View>
  );
}

function PetCard({ pet, compact, now }: { pet: PetDetail; compact: boolean; now: number }) {
  const styles = useThemedStyles(makeStyles);
  const voice = pet.voiceDb == null ? '—' : `${pet.voiceDb} dB`;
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
          {compact ? <Text style={styles.compactNature} numberOfLines={1}>性格 · {pet.natureName || '未知'}</Text> : null}
        </View>
        <EggStatus pet={pet} gender={pet.gender} now={now} compact={compact} />
      </View>
      <View style={styles.badgeRow}>
        {pet.medals?.map((medal) => {
          const gold = medal === '大块头' || medal === '婉转声';
          return <View key={medal} style={[styles.medalBadge, gold ? styles.medalBadgeGold : styles.medalBadgeBlue]}><Image source={medalIcons[medal]} style={styles.medalIcon} resizeMode="contain" /><Text style={[styles.medalBadgeText, !gold && styles.medalBadgeTextBlue]}>{medal}</Text></View>;
        })}
        {!pet.sizeMedalKnown || !pet.voiceMedalKnown ? <Text style={styles.metadataUnknown}>{!pet.sizeMedalKnown && !pet.voiceMedalKnown ? '奖牌未知' : !pet.sizeMedalKnown ? '尺寸奖牌未知' : '声音奖牌未知'}</Text> : !pet.medals?.length ? <Text style={styles.metadataUnknown}>暂无奖牌</Text> : null}
      </View>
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
      <View style={styles.attributeRow}>
        {pet.attributePoints === undefined ? <Text style={styles.metadataUnknown}>三围加点 · 未知</Text> : pet.attributePoints.length ? pet.attributePoints.map((point) => <View key={point} style={styles.attributeChip}><Text style={styles.attributeChipText}>{point}</Text></View>) : <Text style={styles.metadataUnknown}>三围加点 · 无加点</Text>}
      </View>
      {!compact ? (
        <>
          <View style={styles.petDetailRow}>
            <View style={styles.petDetailCell}>
              <Text style={styles.petDetailLabel}>性格</Text>
              <Text style={styles.petDetailValue}>{pet.natureName || '未知'}</Text>
              {pet.natureEffect ? <Text style={styles.petDetailNote}>{pet.natureEffect}</Text> : null}
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
}

export default function HomeInfoScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const {
    ready, uid, homeAllowed, setHomeAllowed, homeResult, homeBusy, homeError, queryHomeData,
  } = useHomeData();
  const [compact, setCompact] = useState(true);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const autoQueryUid = useRef('');
  const prevHadResult = useRef(false);

  useEffect(() => {
    if (!ready) return;
    if (!homeAllowed) {
      autoQueryUid.current = '';
      return;
    }
    if (!uid || homeBusy || autoQueryUid.current === uid) return;
    autoQueryUid.current = uid;
    void queryHomeData();
  }, [ready, uid, homeAllowed, homeBusy, queryHomeData]);

  useEffect(() => {
    // 结果从无到有时打开进场动画窗口；已有结果后的刷新不重播。
    if (homeResult && !prevHadResult.current) beginEntrance();
    prevHadResult.current = Boolean(homeResult);
  }, [homeResult]);

  useEffect(() => {
    if (!homeAllowed || !homeResult) return;
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [homeAllowed, homeResult]);

  const petCount = homeResult?.home.residentPets.length ?? 0;
  const detailCount = homeResult?.pets.length ?? 0;

  return (
    <Page>
      <PageHeader title="家园信息" back />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={homeBusy} onRefresh={() => { if (homeAllowed) void queryHomeData(); }} tintColor={colors.primary} colors={[colors.primary]} />}>
        <Panel>
          <View style={styles.permissionRow}>
            <View style={styles.permissionCopy}>
              <Text style={styles.permissionTitle}>家园信息查询</Text>
              <Text style={styles.permissionNote}>关闭后隐藏查询结果，仅在本机生效。</Text>
            </View>
            <Switch
              value={homeAllowed}
              onValueChange={(value) => void setHomeAllowed(value)}
              trackColor={{ false: colors.line, true: colors.primaryBorder }}
              thumbColor={homeAllowed ? colors.primary : '#fff'}
              ios_backgroundColor={colors.line}
              accessibilityLabel="开启家园信息查询"
            />
          </View>
          {homeError ? <Text accessibilityRole="alert" style={styles.errorText}>{homeError}</Text> : null}
        </Panel>

        <Panel style={styles.tutorialPanel}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: tutorialOpen }} onPress={() => setTutorialOpen((open) => !open)} style={styles.tutorialHeader}>
            <View style={styles.tutorialTitleWrap}>
              <View style={styles.tutorialIcon}><HomeFeatureIcon size={22} /></View>
              <View style={styles.tutorialHeadingCopy}><Text style={styles.tutorialTitle}>使用教程</Text><Text style={styles.tutorialSubtitle}>完整个体资料需要目标玩家在线</Text></View>
            </View>
            <Text style={styles.tutorialToggle}>{tutorialOpen ? '收起' : '展开'}</Text>
          </Pressable>
          {tutorialOpen ? (
            <View style={styles.tutorialBody}>
              <Text style={styles.tutorialSection}>家园查询</Text>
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
        {homeAllowed ? (
          <>
            {homeBusy && !homeResult ? (
              <Panel style={styles.petListPanel}>
                <View style={styles.skeletonHeading}>
                  <Skeleton width={112} height={17} borderRadius={5} />
                  <Skeleton width={56} height={17} borderRadius={5} />
                </View>
                <View style={styles.petGrid}>
                  {[0, 1, 2, 3].map((key) => (
                    <View key={key} style={[styles.petCard, styles.petCardHalf]}>
                      <View style={styles.petTop}>
                        <Skeleton width={41} height={41} borderRadius={11} />
                        <View style={styles.skeletonPetCopy}>
                          <Skeleton width="62%" height={11} borderRadius={4} />
                          <Skeleton width="42%" height={9} borderRadius={4} />
                        </View>
                      </View>
                      <View style={styles.petFacts}>
                        {[0, 1, 2].map((factKey) => <Skeleton key={factKey} height={47} borderRadius={8} style={{ flex: 1 }} />)}
                      </View>
                    </View>
                  ))}
                </View>
              </Panel>
            ) : null}
            {homeResult ? (
              <>
                <Panel style={styles.homeSummary}>
                  <View style={styles.summaryAccent}>
                    <Text style={styles.summaryHomeName}>{homeResult.home.homeName || `${homeResult.uid} 的家园`}</Text>
                    <Text style={styles.summaryMeta}>UID {homeResult.uid} · {homeResult.online === true ? '在线' : homeResult.online === false ? '离线' : '状态未知'}</Text>
                  </View>
                  <View style={styles.countBoxes}>
                    {homeResult.eggCount !== undefined ? <View style={styles.countBox}><Text style={styles.countValue}>{homeResult.eggCount}</Text><Text style={styles.countLabel}>场景蛋数</Text></View> : null}
                    <View style={styles.countBox}><Text style={styles.countValue}>{petCount}</Text><Text style={styles.countLabel}>已放置</Text></View>
                    <View style={styles.countBox}><Text style={styles.countValue}>{detailCount}</Text><Text style={styles.countLabel}>个体信息</Text></View>
                  </View>
                </Panel>

                <Panel style={styles.petListPanel}>
                  <SectionTitle title="家园宠物列表" detail={`${petCount} 只`} />
                  <View style={styles.modeRow}>
                    <Text style={styles.modeHint}>展示模式</Text>
                    <View style={styles.segment}>
                      <Pressable onPress={() => setCompact(true)} style={[styles.segmentButton, compact && styles.segmentActive]}>
                        <Text style={[styles.segmentText, compact && styles.segmentTextActive]}>简洁</Text>
                      </Pressable>
                      <Pressable onPress={() => setCompact(false)} style={[styles.segmentButton, !compact && styles.segmentActive]}>
                        <Text style={[styles.segmentText, !compact && styles.segmentTextActive]}>完整</Text>
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="刷新家园查询"
                      accessibilityState={{ disabled: homeBusy, busy: homeBusy }}
                      onPress={() => void queryHomeData()}
                      disabled={homeBusy}
                      style={({ pressed }) => [styles.refreshButton, pressed && styles.refreshButtonPressed]}>
                      <View style={styles.refreshIconCircle}>
                        {homeBusy ? <ActivityIndicator size="small" color={colors.primary} /> : <RefreshIcon size={16} />}
                      </View>
                    </Pressable>
                  </View>
                  <Text style={styles.mutedText}>{homeResult.eggsSource === 'eggs' ? '蛋状态已查询；预计时间到达后请刷新确认。' : '蛋状态来自家园摘要。'}</Text>
                  {homeResult.eggsNotice ? <Text style={styles.noticeText}>{homeResult.eggsNotice}</Text> : null}
                  {homeResult.eggsError ? <Text style={styles.noticeText}>{homeResult.eggsError}</Text> : null}
                  {homeResult.detailsError ? <Text style={styles.noticeText}>{homeResult.detailsError}</Text> : null}
                  {homeResult.pets.length ? (
                    <View style={styles.petGrid}>
                      {homeResult.pets.map((pet, index) => (
                        <EntranceView key={`${pet.petGid || pet.baseId || index}`} delay={Math.min(index, 10) * 40} style={{ width: compact ? '49%' : '100%' }}>
                          <PetCard pet={pet} compact={compact} now={now} />
                        </EntranceView>
                      ))}
                    </View>
                  ) : homeResult.home.residentPets.length ? (
                    <View style={styles.residentFallbackList}>
                      {homeResult.home.residentPets.map((pet, index) => (
                        <View key={`${pet.id}-${index}`} style={styles.residentFallback}>
                          <PetAvatar image={pet.image} fallbackImage={pet.fallbackImage} baseId={pet.id} small />
                          <View style={styles.residentText}><Text style={styles.residentName}>{pet.name}</Text><Text style={styles.residentMeta}>{pet.guard ? '守卫位' : '居住中'}{pet.level ? ` · Lv.${String(pet.level)}` : ''}{pet.mutation ? ` · ${pet.mutation}` : ''}</Text></View>
                          <EggStatus pet={pet} gender={pet.gender} now={now} />
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.emptyState}><HomeFeatureIcon size={34} /><Text style={styles.emptyText}>接口没有返回家园精灵列表</Text></View>
                  )}
                </Panel>
              </>
            ) : (
              <Panel style={styles.promptPanel}>
                <View style={styles.promptIcon}><HomeFeatureIcon size={36} /></View>
                <Text style={styles.promptTitle}>{homeBusy ? '正在查询家园信息' : uid ? 'UID 已绑定' : '先绑定游戏 UID'}</Text>
                <Text style={styles.promptText}>{uid ? '使用“我的”页面绑定的 UID 查看精灵资料和生蛋状态。' : '请在“我的”页面绑定游戏 UID，家园信息会使用同一个账号。'}</Text>
                {uid ? <ActionButton title={homeBusy ? '读取中…' : '查询家园信息'} onPress={() => void queryHomeData()} disabled={homeBusy} /> : <ActionButton title="去我的页面绑定" onPress={() => router.push('/(tabs)/mine')} />}
              </Panel>
            )}
          </>
        ) : (
          <Panel style={styles.promptPanel}>
            <View style={styles.promptIcon}><HomeFeatureIcon size={36} /></View>
            <Text style={styles.promptTitle}>家园查询已关闭</Text>
            <Text style={styles.promptText}>打开上方开关后，才能在本机读取和显示家园精灵信息。</Text>
          </Panel>
        )}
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
  mutedText: { color: t.colors.muted, fontSize: font.label },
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
  refreshButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  refreshIconCircle: { width: 30, height: 30, borderRadius: 15, backgroundColor: t.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  refreshButtonPressed: { opacity: 0.65 },
  segment: { flexDirection: 'row', backgroundColor: t.colors.surfaceMuted, borderRadius: radius.pill, padding: 2 },
  segmentButton: { minWidth: 55, minHeight: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9 },
  segmentActive: { backgroundColor: t.colors.primary },
  segmentText: { color: t.colors.muted, fontSize: font.caption, fontWeight: '700' },
  segmentTextActive: { color: t.colors.onPrimary, fontWeight: '900' },
  noticeText: { color: t.colors.goldDark, backgroundColor: t.colors.cream, borderRadius: radius.xs, padding: 8, marginTop: 7, fontSize: font.caption, lineHeight: 15 },
  skeletonHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skeletonPetCopy: { flex: 1, gap: 6 },
  petGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', rowGap: 8, marginTop: 5 },
  petCard: { width: '100%', borderRadius: radius.sm, backgroundColor: t.colors.surface, overflow: 'hidden', padding: 7 },
  petCardHalf: { width: '49%' },
  petCardFull: { padding: 10 },
  petTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  avatarFrame: { width: 41, height: 41, borderRadius: radius.sm, borderWidth: 1, borderColor: t.colors.line, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 37, height: 37 },
  avatarFrameFull: { width: 48, height: 48 },
  avatarFull: { width: 44, height: 44 },
  avatarFrameSmall: { width: 30, height: 30, borderRadius: radius.xs },
  avatarSmall: { width: 28, height: 28 },
  avatarFallback: { color: t.colors.primary, fontSize: 22, fontWeight: '900' },
  petTitleBlock: { flex: 1, minWidth: 0 },
  petName: { color: t.colors.ink, fontSize: font.body, fontWeight: '900' },
  petNameFull: { fontSize: font.subtitle },
  petSubTitle: { color: t.colors.primaryDark, fontSize: font.caption, fontWeight: '700', marginTop: 3 },
  petSubTitleFull: { fontSize: font.label, lineHeight: 15 },
  compactNature: { color: t.colors.primaryDark, fontSize: font.caption, marginTop: 3 },
  petFacts: { flexDirection: 'row', gap: 4, marginTop: 6 },
  petFact: { flex: 1, minHeight: 47, borderRadius: radius.xs, paddingHorizontal: 4, paddingVertical: 5, justifyContent: 'center' },
  petFactFull: { minHeight: 54, paddingHorizontal: 9, paddingVertical: 7 },
  factVoice: { backgroundColor: t.colors.primaryPale },
  factHeight: { backgroundColor: t.colors.mint },
  factWeight: { backgroundColor: t.colors.cream },
  factLabel: { color: t.colors.muted, fontSize: font.caption },
  factLabelFull: { fontSize: font.label },
  factValue: { color: t.colors.ink, fontSize: font.caption, fontWeight: '900', marginTop: 4 },
  factValueFull: { fontSize: 14 },
  factPercent: { color: t.colors.greenDark, fontSize: font.caption, fontWeight: '700', marginTop: 3 },
  petDetailRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  petDetailCell: { flex: 1, backgroundColor: t.colors.surface, borderRadius: radius.xs, paddingHorizontal: 8, paddingVertical: 7 },
  petDetailLabel: { color: t.colors.muted, fontSize: font.caption },
  petDetailValue: { color: t.colors.ink, fontSize: font.meta, fontWeight: '700', marginTop: 3 },
  petDetailNote: { color: t.colors.muted, fontSize: font.caption, lineHeight: 13, marginTop: 3 },
  eggStatus: { maxWidth: '48%', flexShrink: 0, alignItems: 'flex-end', borderRadius: radius.xs, paddingHorizontal: 4, paddingVertical: 3 },
  eggStatusCompact: { maxWidth: '44%' },
  eggStatusReady: { backgroundColor: t.colors.mint },
  eggStatusLabel: { color: t.colors.primaryDark, fontSize: font.label, lineHeight: 16, fontWeight: '700', textAlign: 'right' },
  eggStatusLabelCompact: { fontSize: font.caption, lineHeight: 14 },
  eggStatusNote: { color: t.colors.muted, fontSize: font.caption, lineHeight: 13, textAlign: 'right', fontVariant: ['tabular-nums'] },
  eggReady: { color: t.colors.greenDark },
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
  eggGroupLineFull: { fontSize: font.label, lineHeight: 16 },
  attributeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 6 },
  attributeChip: { backgroundColor: t.colors.mint, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 3 },
  attributeChipText: { color: t.colors.greenDark, fontSize: font.caption, fontWeight: '900' },
  residentFallbackList: { gap: 6, marginTop: 6 },
  residentFallback: { flexDirection: 'row', alignItems: 'center', minHeight: 45, borderRadius: radius.sm, backgroundColor: t.colors.surface, paddingHorizontal: 7, paddingVertical: 7, gap: 8 },
  residentText: { flex: 1 },
  residentName: { color: t.colors.ink, fontSize: font.meta, fontWeight: '800' },
  residentMeta: { color: t.colors.muted, fontSize: font.caption, marginTop: 2 },
  emptyState: { alignItems: 'center', paddingVertical: 22 },
  emptyText: { color: t.colors.muted, fontSize: font.label, marginTop: 7 },
  promptPanel: { alignItems: 'center', padding: 20, gap: 6 },
  promptIcon: { width: 54, height: 54, borderRadius: radius.md, backgroundColor: t.colors.primaryPale, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center' },
  promptTitle: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '900' },
  promptText: { color: t.colors.muted, fontSize: font.label, lineHeight: 16, textAlign: 'center', marginBottom: 5 },
});
