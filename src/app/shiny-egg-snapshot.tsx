import { applyAccountSnapshot, assertSnapshotAccount } from '../local-profile-store';
import { accountScreen, type AccountProps } from '../components/AccountScreen';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as SecureStore from 'expo-secure-store';
import { ActionButton, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { CaptureFolderPanel } from '../components/CaptureFolder';
import { useCapturePreview } from '../hooks/useCaptureFolder';
import { PasteIcon } from '../components/icons';
import { collectionStats, createEggCollectionStore, EggCounts, shinyEggs } from '../shiny-eggs';
import { loadShinyEggTimeline, replaceShinyEggTimeline } from '../shiny-egg-timeline-storage';
import {
  parseShinyEggSnapshot,
  planShinyEggSnapshot,
  ShinyEggSnapshot,
  ShinyEggSnapshotPlan,
  snapshotEggCounts,
} from '../shiny-egg-snapshot';
import { ShinyEggTimelineEntry } from '../shiny-egg-timeline';
import { looksLikePcapFile, parsePcapSnapshots } from '../pcap-snapshot';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

function dateText(seconds: number): string {
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function planTotal(plan: ShinyEggSnapshotPlan): { types: number; quantity: number } {
  const values = Object.values(plan.counts);
  return { types: values.filter((value) => value > 0).length, quantity: values.reduce((sum, value) => sum + value, 0) };
}

export default accountScreen(ShinyEggSnapshotScreen, true);

function ShinyEggSnapshotScreen({ uid, scope }: AccountProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const scrollRef = useRef<ScrollView>(null);
  const parsingRef = useRef(false);
  const [text, setText] = useState('');
  const [snapshot, setSnapshot] = useState<ShinyEggSnapshot | null>(null);
  const [parseError, setParseError] = useState('');
  const [counts, setCounts] = useState<EggCounts | null>(null);
  const [timeline, setTimeline] = useState<ShinyEggTimelineEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [savedCounts, savedTimeline] = await Promise.all([createEggCollectionStore(SecureStore, scope).load(), loadShinyEggTimeline(scope)]);
      setCounts(savedCounts);
      setTimeline(savedTimeline);
      setNow(Date.now());
    } catch {
      setLoadError('无法读取本机收集记录，请重试。');
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useFocusEffect(useCallback(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]));

  const parse = useCallback((value: string): boolean => {
    const trimmed = value.trim();
    if (!trimmed) {
      setSnapshot(null);
      setParseError('先粘贴快照 JSON，或选择一个 JSON / pcap 文件。');
      return false;
    }
    try {
      const next = parseShinyEggSnapshot(trimmed);
      assertSnapshotAccount(uid, { eggs: next });
      setSnapshot(next);
      setParseError('');
      setNow(Date.now());
      return true;
    } catch (error) {
      setSnapshot(null);
      setParseError(error instanceof Error ? error.message : '快照无法解析。');
      return false;
    }
  }, [uid]);

  // 解析成功后收起大文本框，让「快照」和更新按钮直接出现在首屏；要点修改内容再展开。
  const reveal = useCallback(() => {
    setCollapsed(true);
    setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: true }), 80);
  }, []);

  const capture = useCapturePreview('eggs', useCallback((result) => {
    const next = result?.eggs ?? null;
    setSnapshot(next);
    setText(next ? JSON.stringify(next) : '');
    setParseError('');
    setNow(Date.now());
    if (next) reveal();
    else setCollapsed(false);
  }, [reveal]), busy, uid);
  const locked = parsing || busy || capture.working;

  const expandInput = () => {
    setCollapsed(false);
    setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: true }), 40);
  };

  // 解析 pcap / JSON 时先让「正在解析」显示出来，再执行同步解析。
  const runParsing = useCallback(async (task: () => void | Promise<void>) => {
    if (parsingRef.current) return;
    parsingRef.current = true;
    setParsing(true);
    setParseError('');
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 40));
      await task();
    } finally {
      parsingRef.current = false;
      setParsing(false);
    }
  }, []);

  const readText = () => {
    capture.manualInput();
    void runParsing(() => {
      if (parse(text)) reveal();
      else setCollapsed(false);
    });
  };

  const paste = async () => {
    if (parsingRef.current || locked) return;
    try {
      const value = await Clipboard.getStringAsync();
      if (!value.trim()) {
        Alert.alert('提示', '剪贴板里没有内容。');
        return;
      }
      capture.manualInput();
      setText(value);
      await runParsing(() => {
        if (parse(value)) reveal();
        else setCollapsed(false);
      });
    } catch {
      Alert.alert('粘贴失败', '无法读取剪贴板，请手动粘贴快照。');
    }
  };

  const pickFile = async () => {
    if (parsingRef.current || locked) return;
    try {
      const picked = await capture.pickFile();
      if (!picked) return;
      await runParsing(async () => {
        const bytes = new Uint8Array(await picked.arrayBuffer());
        if (looksLikePcapFile(bytes)) {
          const parsed = parsePcapSnapshots(bytes);
          if (!parsed.eggs) {
            setSnapshot(null);
            setCollapsed(false);
            setParseError(parsed.warnings[0] ?? '这份 pcap 里没有可用的异色蛋数据（需要包含 0x1344 背包页面）。');
            return;
          }
          assertSnapshotAccount(uid, parsed);
          setText(JSON.stringify(parsed.eggs));
          setSnapshot(parsed.eggs);
          setParseError('');
          setNow(Date.now());
          reveal();
          return;
        }
        const value = new TextDecoder().decode(bytes);
        setText(value);
        if (parse(value)) reveal();
        else setCollapsed(false);
      });
    } catch (error) {
      setSnapshot(null);
      setCollapsed(false);
      setParseError(error instanceof Error ? error.message : '读取文件失败，请选择快照 JSON 或 PCAPdroid 的 pcap 文件。');
    }
  };

  const replacePlan = useMemo(() => {
    if (!snapshot || !counts || !timeline) return null;
    try {
      return planShinyEggSnapshot(snapshot, counts, timeline, 'replace', now);
    } catch (error) {
      return error instanceof Error ? error.message : '无法计算覆盖结果。';
    }
  }, [snapshot, counts, timeline, now]);

  const updatePlan = useMemo(() => {
    if (!snapshot || !counts || !timeline) return null;
    try {
      return planShinyEggSnapshot(snapshot, counts, timeline, 'update', now);
    } catch (error) {
      return error instanceof Error ? error.message : '无法计算更新结果。';
    }
  }, [snapshot, counts, timeline, now]);

  const snapshotSummary = useMemo(() => {
    if (!snapshot) return null;
    const snapshotCounts = snapshotEggCounts(snapshot);
    return collectionStats(shinyEggs, snapshotCounts);
  }, [snapshot]);
  const currentSummary = useMemo(() => counts ? collectionStats(shinyEggs, counts) : null, [counts]);

  const planError = typeof replacePlan === 'string' ? replacePlan
    : typeof updatePlan === 'string' ? updatePlan : '';
  const replaceOk = replacePlan && typeof replacePlan !== 'string' ? replacePlan : null;
  const updateOk = updatePlan && typeof updatePlan !== 'string' ? updatePlan : null;
  const compact = collapsed && snapshot !== null && currentSummary !== null;

  const apply = async (plan: ShinyEggSnapshotPlan) => {
    if (busy || !snapshot) return;
    setBusy(true);
    try {
      if (!await capture.verify()) return;
      await applyAccountSnapshot({ eggs: snapshot }, async target => {
        await createEggCollectionStore(SecureStore, target).replaceAll(plan.counts);
        await replaceShinyEggTimeline(target, plan.timeline);
      });
      await capture.imported();
      setCounts(plan.counts);
      setTimeline(plan.timeline);
      setNow(Date.now());
      const total = planTotal(plan);
      Alert.alert('已更新', `收集数量 ${total.types} 种 / ${total.quantity} 枚，时间线 ${plan.timeline.length} 条。`);
    } catch (error) {
      Alert.alert('更新失败', error instanceof Error ? error.message : '本机收集记录未能完整写入，请重试。');
    } finally {
      setBusy(false);
    }
  };

  const confirmReplace = () => {
    if (!replaceOk || !snapshot || busy) return;
    const total = planTotal(replaceOk);
    Alert.alert(
      '覆盖为这份快照？',
      `收集数量会重置为 ${total.types} 种 / ${total.quantity} 枚，时间线按快照重建为 ${replaceOk.timeline.length} 条。现有的收集数量与时间线都会被覆盖。`,
      [
        { text: '取消', style: 'cancel' },
        { text: '覆盖', style: 'destructive', onPress: () => void apply(replaceOk) },
      ],
    );
  };

  const confirmUpdate = () => {
    if (!updateOk || !snapshot || busy) return;
    Alert.alert(
      '按差异更新？',
      `相对当前记录：新增 ${updateOk.added} 枚，减少 ${updateOk.removed} 枚。\n新增使用快照中的获得日期；减少的日期记为今天（${dateText(now / 1000)}）。更新后收集数量以快照为准。`,
      [
        { text: '取消', style: 'cancel' },
        { text: '更新', onPress: () => void apply(updateOk) },
      ],
    );
  };

  return (
    <Page>
      <PageHeader title="更新异色蛋收集" back />
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Text style={styles.hint}>仅更新当前账号 · UID {uid}</Text>
        <CaptureFolderPanel capture={capture} disabled={busy || parsing} />
        {!compact ? (
          <Panel>
            <SectionTitle title="粘贴异色蛋快照" detail="JSON / pcap 均可" />
            <Text style={styles.hint}>
              粘贴异色蛋快照 JSON，或选择 PCAPdroid 导出的 .pcap 文件。首次使用点「覆盖为快照」，以后点「按差异更新」。
            </Text>
            <View style={styles.inputWrap}>
              <TextInput
                accessibilityLabel="异色蛋快照 JSON"
                value={text}
                editable={!locked}
                onChangeText={(value) => {
                  capture.manualInput();
                  setSnapshot(null);
                  setText(value);
                }}
                multiline
                scrollEnabled
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="粘贴快照 JSON…"
                placeholderTextColor={colors.subtle}
                style={styles.input}
              />
              <Pressable accessibilityRole="button" accessibilityLabel="从剪贴板粘贴快照" disabled={locked} onPress={() => void paste()} style={[styles.clipButton, locked && styles.clipButtonDisabled]}>
                <PasteIcon size={16} color={colors.onPrimary} />
              </Pressable>
            </View>
            <View style={styles.buttonRow}>
              <View style={styles.flex}><ActionButton title="读取快照" tone="soft" compact disabled={locked} onPress={readText} /></View>
              <View style={styles.flex}><ActionButton title="选择 JSON / pcap 文件" tone="soft" compact disabled={locked} onPress={() => void pickFile()} /></View>
            </View>
            {parsing ? (
              <View style={styles.busyRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.busyText}>正在解析快照…</Text>
              </View>
            ) : null}
            {parseError ? <Text accessibilityRole="alert" style={styles.error}>{parseError}</Text> : null}
          </Panel>
        ) : null}

        {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
        {loading && !counts ? (
          <Panel style={styles.state}><ActivityIndicator color={colors.primary} /><Text style={styles.hint}>正在读取本机记录…</Text></Panel>
        ) : snapshot && snapshotSummary && currentSummary ? (
          <>
            <Panel>
              <SectionTitle
                title="快照"
                detail={dateText(snapshot.capturedAt)}
                action={compact ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="修改快照内容" hitSlop={8} onPress={expandInput}>
                    <Text style={styles.linkText}>修改内容</Text>
                  </Pressable>
                ) : undefined}
              />
              <Text style={styles.identity}>{snapshot.name ? `${snapshot.name} · ` : ''}UID {snapshot.uid}</Text>
              <Text style={styles.detail}>异色蛋 {snapshotSummary.collected} 种 / {snapshotSummary.quantity} 枚</Text>
              <Text style={styles.detail}>当前记录 {currentSummary.collected} 种 / {currentSummary.quantity} 枚 · 时间线 {timeline?.length ?? 0} 条</Text>
            </Panel>

            {planError ? <Text accessibilityRole="alert" style={styles.error}>{planError}</Text> : null}

            {updateOk || replaceOk ? (
              <Panel>
                <SectionTitle
                  title="更新收藏"
                  detail={updateOk ? `新增 ${updateOk.added} 枚 · 减少 ${updateOk.removed} 枚` : undefined}
                />
                <Text style={styles.hint}>
                  「按差异更新」保留原来的时间线，只补这次的变化；「覆盖为快照」会按快照重写收集数量并重建时间线，旧的收集数量与时间线都会被覆盖。
                </Text>
                <View style={styles.actionRow}>
                  <View style={styles.flex}>
                    <ActionButton title={busy ? '处理中…' : '按差异更新'} onPress={confirmUpdate} disabled={locked || !updateOk} />
                  </View>
                  <View style={styles.flex}>
                    <ActionButton title={busy ? '处理中…' : '覆盖为快照'} tone="soft" onPress={confirmReplace} disabled={locked || !replaceOk} />
                  </View>
                </View>
                {busy ? (
                  <View style={styles.busyRow}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.busyText}>正在写入本机收集记录…</Text>
                  </View>
                ) : null}
              </Panel>
            ) : null}

            {updateOk ? (
              <Panel>
                <SectionTitle title="差异明细" detail={updateOk.changes.length ? `${updateOk.changes.length} 种变化` : '无变化'} />
                <Text style={styles.hint}>
                  按差异更新时，新增的日期用蛋的获得日期；减少的日期记为更新当天。
                </Text>
                {updateOk.changes.length ? (
                  <View style={styles.changeList}>
                    {updateOk.changes.map((change) => (
                      <Text key={change.eggId} style={styles.changeLine}>
                        {change.eggName}  {change.before} → {change.after}
                        {change.added > 0 ? `  （新增 ${change.added}）` : ''}{change.removed > 0 ? `  （减少 ${change.removed}）` : ''}
                      </Text>
                    ))}
                  </View>
                ) : <Text style={styles.detail}>与当前记录一致，不需要改动。</Text>}
              </Panel>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4, gap: 10, paddingBottom: 28 },
  hint: { color: t.colors.muted, fontSize: font.label, lineHeight: 18 },
  inputWrap: { marginTop: 10, marginBottom: 10 },
  buttonRow: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  input: {
    height: 108,
    textAlignVertical: 'top',
    backgroundColor: t.colors.surface,
    color: t.colors.ink,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: t.colors.line,
    padding: 10,
    paddingBottom: 44,
    fontSize: font.meta,
    lineHeight: 18,
  },
  clipButton: {
    position: 'absolute', right: 8, bottom: 8, width: 38, height: 34, borderRadius: radius.pill,
    backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  clipButtonDisabled: { opacity: 0.45 },
  error: { color: t.colors.red, fontSize: font.meta, lineHeight: 18, marginTop: 8 },
  state: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  identity: { color: t.colors.ink, fontSize: font.body, fontWeight: '900' },
  detail: { color: t.colors.muted, fontSize: font.label, marginTop: 5, lineHeight: 17 },
  linkText: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '800' },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  busyText: { color: t.colors.muted, fontSize: font.label },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  changeList: { marginTop: 8, marginBottom: 4, gap: 4 },
  changeLine: { color: t.colors.inkSoft, fontSize: font.label, lineHeight: 17 },
});
