import { applyAccountSnapshot, assertSnapshotAccount, loadLocalProfileStore } from '../local-profile-store';
import { accountScreen, type AccountProps } from '../components/AccountScreen';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { ActionButton, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { CaptureFolderPanel } from '../components/CaptureFolder';
import { useCapturePreview } from '../hooks/useCaptureFolder';
import type { CaptureTarget } from '../capture-folder';
import { collectionStats, createEggCollectionStore, EggCounts, shinyEggs } from '../shiny-eggs';
import { loadShinyEggTimeline, replaceShinyEggTimeline } from '../shiny-egg-timeline-storage';
import { ShinyEggTimelineEntry } from '../shiny-egg-timeline';
import { planShinyEggSnapshot, snapshotEggCounts } from '../shiny-egg-snapshot';
import { summarizeGlassRecords } from '../glass-snapshot';
import { GlassRecord, loadGlassRecords, saveGlassRecords } from '../glass-store';
import { looksLikePcapFile, parsePcapSnapshots, PcapSnapshotResult } from '../pcap-snapshot';
import { type LocalHomeSnapshot, LocalProfile, localProfileChanges, mergeLocalProfile, prismBallSummary } from '../local-profile';
import { formatProfileTime } from '../hooks/useLocalProfile';
import { font, Theme, useTheme, useThemedStyles } from '../theme';

type CurrentLocalData = {
  profiles: Record<string, LocalProfile>;
  counts: EggCounts;
  timeline: ShinyEggTimelineEntry[];
  glass: GlassRecord[];
};

function valueText(value: string | number | undefined): string {
  if (value === undefined) return '—';
  return typeof value === 'number' ? value.toLocaleString() : value;
}

function homeUpdateText(incoming?: LocalHomeSnapshot, merged?: LocalHomeSnapshot): string {
  if (!incoming) {
    const kept = merged ? `，保留原有的 ${merged.pets.length} 只家园精灵` : '';
    return `文件中没有完整的家园信息${kept}。请在游戏中进入自己的家园后再更新。`;
  }
  if (merged && merged.capturedAt > incoming.capturedAt) {
    return `本地家园记录较新，保留原有的 ${merged.pets.length} 只家园精灵。`;
  }
  const withEgg = incoming.pets.filter(pet => pet.gender !== '雄性' && (pet.haveEgg === true || pet.eggStatus === 'available')).length;
  return `家园将更新为 ${incoming.pets.length} 只精灵${withEgg ? `，其中 ${withEgg} 只已有蛋` : ''}。`;
}

export default accountScreen(ProfileSnapshotScreen, true);

function ProfileSnapshotScreen({ uid, scope }: AccountProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const parsingRef = useRef(false);
  const [data, setData] = useState<CurrentLocalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [parsed, setParsed] = useState<PcapSnapshotResult | null>(null);
  const [parseError, setParseError] = useState('');
  const [parsing, setParsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const capture = useCapturePreview('profile', useCallback((result) => {
    setParsed(result);
    setParseError('');
    setNow(Date.now());
  }, []), busy, uid);

  const load = useCallback(async () => {
    try {
      const [store, counts, timeline, glass] = await Promise.all([
        loadLocalProfileStore(), createEggCollectionStore(SecureStore, scope).load(), loadShinyEggTimeline(scope), loadGlassRecords(scope),
      ]);
      setData({ profiles: store.profiles, counts, timeline, glass });
      setLoadError('');
    } catch {
      setLoadError('无法读取本机记录，请重试。');
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  const pickFile = async () => {
    if (parsingRef.current || busy) return;
    try {
      const picked = await capture.pickFile();
      if (!picked) return;
      parsingRef.current = true;
      setParsing(true);
      setParseError('');
      try {
        // 先让「正在解析…」渲染出来，再开始同步解析。
        await new Promise<void>((resolve) => setTimeout(resolve, 40));
        const bytes = new Uint8Array(await picked.arrayBuffer());
        if (!looksLikePcapFile(bytes)) {
          setParsed(null);
          setParseError('请选择 PCAPdroid 导出的 pcap 文件。');
          return;
        }
        const result = parsePcapSnapshots(bytes);
        if (!result.profile) {
          setParsed(null);
          setParseError(result.warnings[0] ?? '这份 pcap 里没有可用的登录档案数据（需要包含 0x0102 登录响应）。');
          return;
        }
        assertSnapshotAccount(uid, result);
        setParsed(result);
        setNow(Date.now());
      } finally {
        parsingRef.current = false;
        setParsing(false);
      }
    } catch (error) {
      setParsed(null);
      setParseError(error instanceof Error ? error.message : '读取文件失败，请选择 PCAPdroid 的 pcap 文件。');
    }
  };

  const preview = useMemo(() => {
    if (!parsed?.profile || !data) return null;
    const incoming = parsed.profile;
    const previous = data.profiles[incoming.uid];
    const merged = mergeLocalProfile(previous, incoming);
    const changes = localProfileChanges(previous, incoming);
    const eggStatsNow = collectionStats(shinyEggs, data.counts);
    let eggs: {
      snapshotCount: number; snapshotKinds: number; added: number; removed: number;
      changes: number; error: string;
    } | null = null;
    if (parsed.eggs) {
      try {
        const snapshotCounts = snapshotEggCounts(parsed.eggs);
        const stats = collectionStats(shinyEggs, snapshotCounts);
        const plan = planShinyEggSnapshot(parsed.eggs, data.counts, data.timeline, 'update', now);
        eggs = {
          snapshotCount: stats.quantity,
          snapshotKinds: stats.collected,
          added: plan.added,
          removed: plan.removed,
          changes: plan.changes.length,
          error: '',
        };
      } catch (error) {
        eggs = { snapshotCount: 0, snapshotKinds: 0, added: 0, removed: 0, changes: 0,
          error: error instanceof Error ? error.message : '无法计算异色蛋差异。' };
      }
    }

    const glassNow = summarizeGlassRecords(data.glass);
    const glassNext = parsed.glass ? summarizeGlassRecords(parsed.glass.records) : null;

    const homeText = homeUpdateText(incoming.home, merged.home);
    return { incoming, previous, homeText, changes, eggStatsNow, eggs, glassNow, glassNext, prism: prismBallSummary(incoming) };
  }, [parsed, data, now]);

  const confirmApply = () => {
    if (!preview || !parsed?.profile || busy) return;
    const { incoming, previous, eggs, glassNext, glassNow } = preview;
    const lines = [`当前账号 UID ${uid}`];
    if (!previous) lines.push('将新建这个账号的本地档案。');
    if (previous && incoming.capturedAt < previous.capturedAt) lines.push('注意，文件中的数据早于该账号的现有档案。');
    lines.push(`个人档案：角色等级 ${valueText(incoming.level)} · 世界等级 ${valueText(incoming.worldLevel)} · 图鉴 ${valueText(incoming.handbookCount ?? incoming.handbookNos?.length)}`);
    lines.push(preview.homeText);
    if (eggs?.error) lines.push(`异色蛋差异无法计算（${eggs.error}），将不改动异色蛋记录。`);
    else if (eggs) lines.push(`异色蛋：${eggs.snapshotKinds} 种 / ${eggs.snapshotCount} 枚（按差异更新：新增 ${eggs.added} 枚，减少 ${eggs.removed} 枚）`);
    else lines.push('文件中没有异色蛋数据，保留现有记录。');
    if (glassNext) lines.push(`炫彩统计：${glassNext.speciesCount} 种 / ${glassNext.cardCount} 张色卡（覆盖现有 ${glassNow.speciesCount} 种 / ${glassNow.cardCount} 张）`);
    else lines.push('文件中没有炫彩数据，保留现有记录。');
    if (preview.prism) lines.push(`棱镜球：已有 ${preview.prism.owned} + 可做 ${preview.prism.craftable} = ${preview.prism.total} 个（分光水晶 ${preview.prism.crystal}，赛季款 ${preview.prism.seasonalTotal} 个）`);
    else if (previous?.prismBag) lines.push('文件中没有背包数据，保留现有棱镜球数量。');
    lines.push('数据只会写入这台手机，不会请求接口。');
    Alert.alert('更新本地档案？', lines.join('\n'), [
      { text: '取消', style: 'cancel' },
      { text: '更新', onPress: () => void apply() },
    ]);
  };

  const apply = async () => {
    if (!parsed?.profile || !preview || busy) return;
    setBusy(true);
    try {
      if (!await capture.verify()) return;
      const imported: CaptureTarget[] = ['profile'];
      await applyAccountSnapshot(parsed, async target => {
        if (parsed.eggs && preview.eggs && !preview.eggs.error) {
          const plan = planShinyEggSnapshot(parsed.eggs, data?.counts ?? {}, data?.timeline ?? [], 'update', now);
          await createEggCollectionStore(SecureStore, target).replaceAll(plan.counts);
          await replaceShinyEggTimeline(target, plan.timeline);
          imported.push('eggs');
        }
        if (parsed.glass) {
          await saveGlassRecords(target, parsed.glass.records);
          imported.push('glass');
        }
      });
      await capture.imported(imported);
      await load();
      setParsed(null);
      Alert.alert('已更新', '已将档案更新保存到本机。', [
        { text: '查看我的', onPress: () => router.dismissTo('/mine') },
      ]);
    } catch (error) {
      Alert.alert('更新失败', error instanceof Error ? error.message : '本机记录没有完整写入，请重试。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader title="更新档案" back />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Text style={styles.hint}>仅更新当前账号 · UID {uid}</Text>
        <CaptureFolderPanel capture={capture} disabled={busy || parsing} />
        <Panel>
          <SectionTitle title="手动导入" action={
            <ActionButton title="选择文件" compact tone="soft" onPress={() => void pickFile()} disabled={busy || parsing || capture.working} />
          } />
          {!parsed && <Text style={styles.hint}>在本机预览个人档案、家园、图鉴、异色蛋和炫彩统计，确认后再写入。</Text>}
          {parsing ? (
            <View style={styles.busyRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.busyText}>正在读取档案…</Text>
            </View>
          ) : null}
          {parseError ? <Text accessibilityRole="alert" style={styles.error}>{parseError}</Text> : null}
        </Panel>

        {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
        {loading && !data ? (
          <Panel style={styles.state}><ActivityIndicator color={colors.primary} /><Text style={styles.hint}>正在读取本机记录…</Text></Panel>
        ) : null}

        {preview ? (
          <>
            <Panel>
              <SectionTitle title="更新预览" detail={formatProfileTime(preview.incoming.capturedAt)} />
              {preview.previous && preview.incoming.capturedAt < preview.previous.capturedAt ? (
                <Text style={styles.warning}>文件中的数据早于该账号的本地档案，更新可能覆盖较新的数据。</Text>
              ) : null}
              <Text style={styles.identity}>{preview.incoming.name || '未命名玩家'} · UID {preview.incoming.uid}</Text>
              <Text style={styles.detail}>
                角色等级 {valueText(preview.incoming.level)} · 世界等级 {valueText(preview.incoming.worldLevel)} · 持有精灵 {valueText(preview.incoming.petCount ?? preview.incoming.pets?.length)} 只
              </Text>
              <Text style={styles.detail}>
                图鉴已收集 {valueText(preview.incoming.handbookCount ?? preview.incoming.handbookNos?.length)} / 497 · 异色精灵 {valueText(preview.incoming.shiningCount)} · 炫彩精灵 {valueText(preview.incoming.glassCount)}
              </Text>
              {preview.prism ? (
                <Text style={styles.detail}>
                  棱镜球 已有 {preview.prism.owned} + 可做 {preview.prism.craftable} = {preview.prism.total} 个 · 分光水晶 {preview.prism.crystal.toLocaleString()} · 赛季款 {preview.prism.seasonalTotal} 个
                </Text>
              ) : null}
              <Text style={styles.detail}>{preview.homeText}</Text>
            </Panel>

            <Panel>
              <SectionTitle
                title="本地档案变化"
                detail={preview.previous ? '同一 UID 合并' : '新建本地档案'}
              />
              {preview.changes.length ? (
                <View style={styles.changeList}>
                  {preview.changes.map((change) => (
                    <Text key={change.key} style={styles.changeLine}>
                      {change.label}  {valueText(change.before)} → {valueText(change.after)}
                    </Text>
                  ))}
                </View>
              ) : <Text style={styles.detail}>个人档案的统计数值没有变化。</Text>}
              <Text style={styles.hint}>
                {preview.previous ? '文件中缺少的项目会保留上次的数据。' : '图鉴、异色精灵和炫彩精灵明细来自本次导入的文件。'}
              </Text>
            </Panel>

            <Panel>
              <SectionTitle title="异色蛋" detail={parsed?.eggs ? `${preview.eggs?.snapshotKinds ?? 0} 种 / ${preview.eggs?.snapshotCount ?? 0} 枚` : '未包含'} />
              {preview.eggs?.error ? <Text style={styles.error}>{preview.eggs.error}</Text> : null}
              {preview.eggs && !preview.eggs.error ? (
                <>
                  <Text style={styles.detail}>当前记录 {preview.eggStatsNow.collected} 种 / {preview.eggStatsNow.quantity} 枚</Text>
                  <Text style={styles.detail}>按差异更新：新增 {preview.eggs.added} 枚 · 减少 {preview.eggs.removed} 枚 · {preview.eggs.changes} 种变化</Text>
                  <Text style={styles.hint}>保留原来的时间线，只补这次的变化；减少的数量记在今天。</Text>
                </>
              ) : parsed?.eggs ? null : <Text style={styles.hint}>文件中没有异色蛋数据，将保留现有记录。</Text>}
            </Panel>

            <Panel>
              <SectionTitle
                title="炫彩统计"
                detail={preview.glassNext ? `${preview.glassNext.speciesCount} 种 / ${preview.glassNext.cardCount} 张色卡` : '未包含'}
              />
              {preview.glassNext ? (
                <>
                  <Text style={styles.detail}>
                    常规 {preview.glassNext.commonCount} · 赛季炫彩 {preview.glassNext.seasonCount} · 隐藏黑白 {preview.glassNext.hiddenCount}
                    {preview.glassNext.unknownCount ? ` · 未收录编号 ${preview.glassNext.unknownCount}` : ''}
                  </Text>
                  <Text style={styles.detail}>当前记录 {preview.glassNow.speciesCount} 种 / {preview.glassNow.cardCount} 张色卡</Text>
                  <Text style={styles.hint}>用这份快照整体替换本机的炫彩收藏记录。</Text>
                </>
              ) : <Text style={styles.hint}>文件中没有炫彩数据，将保留现有记录。</Text>}
            </Panel>

            {parsed?.warnings.length ? (
              <Panel>
                <SectionTitle title="解析提示" />
                {parsed.warnings.map((warning, index) => <Text key={index} style={styles.warning}>{warning}</Text>)}
              </Panel>
            ) : null}

            <Panel>
              <ActionButton title={busy ? '正在写入…' : '确认更新本地档案'} onPress={confirmApply} disabled={busy || parsing || capture.working} />
              {busy ? (
                <View style={styles.busyRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.busyText}>正在写入本机记录…</Text>
                </View>
              ) : null}
              <Text style={styles.hint}>确认前会再提示一次。数据只写入本机，不会调用官方接口。</Text>
            </Panel>
          </>
        ) : null}
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4, gap: 10, paddingBottom: 28 },
  hint: { color: t.colors.muted, fontSize: font.label, lineHeight: 18, marginTop: 6 },
  error: { color: t.colors.red, fontSize: font.meta, lineHeight: 18, marginTop: 8 },
  state: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  identity: { color: t.colors.ink, fontSize: font.body, fontWeight: '900', marginTop: 6 },
  detail: { color: t.colors.inkSoft, fontSize: font.label, marginTop: 5, lineHeight: 17 },
  warning: { color: t.colors.goldDark, fontSize: font.label, lineHeight: 17, marginTop: 4 },
  changeList: { marginTop: 8, marginBottom: 4, gap: 4 },
  changeLine: { color: t.colors.inkSoft, fontSize: font.label, lineHeight: 17 },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  busyText: { color: t.colors.muted, fontSize: font.label },
});
