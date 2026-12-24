import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { File } from 'expo-file-system';
import { ActionButton, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { PasteIcon } from '../components/icons';
import { GlassRecord, loadGlassRecords, saveGlassRecords } from '../glass-store';
import {
  GlassSnapshot,
  parseGlassSnapshot,
  summarizeGlassRecords,
} from '../glass-snapshot';
import { looksLikePcapFile, parsePcapSnapshots } from '../pcap-snapshot';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

function dateText(seconds: number): string {
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function GlassSnapshotScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const scrollRef = useRef<ScrollView>(null);
  const parsingRef = useRef(false);
  const [text, setText] = useState('');
  const [snapshot, setSnapshot] = useState<GlassSnapshot | null>(null);
  const [parseError, setParseError] = useState('');
  const [records, setRecords] = useState<GlassRecord[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setRecords(await loadGlassRecords());
    } catch {
      setLoadError('无法读取本机炫彩记录，请重试。');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]));

  const parse = useCallback((value: string): boolean => {
    const trimmed = value.trim();
    if (!trimmed) {
      setSnapshot(null);
      setParseError('先粘贴炫彩快照 JSON，或选择一个 JSON / pcap 文件。');
      return false;
    }
    try {
      setSnapshot(parseGlassSnapshot(trimmed));
      setParseError('');
      return true;
    } catch (error) {
      setSnapshot(null);
      setParseError(error instanceof Error ? error.message : '快照无法解析。');
      return false;
    }
  }, []);

  // 解析成功后收起大文本框，让「快照」和「覆盖为快照」直接出现在首屏；要点修改内容再展开。
  const reveal = useCallback(() => {
    setCollapsed(true);
    setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: true }), 80);
  }, []);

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
    void runParsing(() => {
      if (parse(text)) reveal();
      else setCollapsed(false);
    });
  };

  const paste = async () => {
    if (parsingRef.current) return;
    try {
      const value = await Clipboard.getStringAsync();
      if (!value.trim()) {
        Alert.alert('提示', '剪贴板里没有内容。');
        return;
      }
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
    if (parsingRef.current) return;
    try {
      const picked = await File.pickFileAsync();
      if (picked.canceled) return;
      await runParsing(async () => {
        const bytes = new Uint8Array(await picked.result.arrayBuffer());
        if (looksLikePcapFile(bytes)) {
          const parsed = parsePcapSnapshots(bytes);
          if (!parsed.glass) {
            setSnapshot(null);
            setCollapsed(false);
            setParseError(parsed.warnings[0] ?? '这份 pcap 里没有可用的炫彩数据（需要包含 0x1346 宠物列表）。');
            return;
          }
          setText(JSON.stringify(parsed.glass));
          setSnapshot(parsed.glass);
          setParseError('');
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

  const snapshotSummary = useMemo(() => snapshot ? summarizeGlassRecords(snapshot.records) : null, [snapshot]);
  const currentSummary = useMemo(() => records ? summarizeGlassRecords(records) : null, [records]);
  const compact = collapsed && snapshot !== null && currentSummary !== null;

  const confirmApply = () => {
    if (!snapshot || !snapshotSummary || !currentSummary || busy) return;
    Alert.alert(
      '覆盖炫彩收藏为这份快照？',
      `本机现有 ${currentSummary.speciesCount} 种 / ${currentSummary.cardCount} 张色卡，会被快照里的 ${snapshotSummary.speciesCount} 种 / ${snapshotSummary.cardCount} 张色卡替换（常规 ${snapshotSummary.commonCount} · 赛季炫彩 ${snapshotSummary.seasonCount} · 隐藏黑白 ${snapshotSummary.hiddenCount}${snapshotSummary.unknownCount ? ` · 未收录编号 ${snapshotSummary.unknownCount}` : ''}）。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '覆盖',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusy(true);
              try {
                await saveGlassRecords(snapshot.records);
                setRecords(snapshot.records);
                Alert.alert('已更新', `${snapshotSummary.speciesCount} 种精灵 / ${snapshotSummary.cardCount} 张色卡。`);
              } catch {
                Alert.alert('更新失败', '炫彩记录没有保存，请检查设备空间后重试。');
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ],
    );
  };

  return (
    <Page>
      <PageHeader title="炫彩抓包更新" back />
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {!compact ? (
          <Panel>
            <SectionTitle title="粘贴炫彩快照" detail="由 pcap 的 glass_info 汇总" />
            <Text style={styles.hint}>
              粘贴炫彩快照 JSON，或直接选择 PCAPdroid 抓到的 pcap 文件；App 会在本机解析。读取后会预览快照内容。
            </Text>
            <View style={styles.inputWrap}>
              <TextInput
                accessibilityLabel="炫彩抓包快照 JSON"
                value={text}
                onChangeText={setText}
                multiline
                scrollEnabled
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="粘贴炫彩快照 JSON…"
                placeholderTextColor={colors.subtle}
                style={styles.input}
              />
              <Pressable accessibilityRole="button" accessibilityLabel="从剪贴板粘贴炫彩快照" disabled={parsing} onPress={() => void paste()} style={[styles.clipButton, parsing && styles.clipButtonDisabled]}>
                <PasteIcon size={16} color={colors.onPrimary} />
              </Pressable>
            </View>
            <View style={styles.buttonRow}>
              <View style={styles.flex}><ActionButton title="读取快照" tone="soft" compact disabled={parsing} onPress={readText} /></View>
              <View style={styles.flex}><ActionButton title="选择 JSON / pcap 文件" tone="soft" compact disabled={parsing} onPress={() => void pickFile()} /></View>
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
        {loading && !records ? (
          <Panel style={styles.state}><ActivityIndicator color={colors.primary} /><Text style={styles.hint}>正在读取本机炫彩记录…</Text></Panel>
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
              <Text style={styles.detail}>{snapshotSummary.speciesCount} 种精灵 · {snapshotSummary.cardCount} 张色卡</Text>
              <Text style={styles.detail}>常规 {snapshotSummary.commonCount} · 赛季炫彩 {snapshotSummary.seasonCount} · 隐藏黑白 {snapshotSummary.hiddenCount}{snapshotSummary.unknownCount ? ` · 未收录编号 ${snapshotSummary.unknownCount}` : ''}</Text>
              <Text style={styles.detail}>当前记录 {currentSummary.speciesCount} 种 / {currentSummary.cardCount} 张色卡</Text>
            </Panel>
            <Panel>
              <SectionTitle title="覆盖炫彩收藏" detail="替换手动记录" />
              <Text style={styles.hint}>
                用快照里的「精灵 → 色卡 → 数量」整体替换本机的炫彩收藏记录，原来手动登记的记录会全部被覆盖。
              </Text>
              <ActionButton title={busy ? '正在更新…' : '覆盖为快照'} onPress={confirmApply} disabled={busy} />
              {busy ? (
                <View style={styles.busyRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.busyText}>正在写入本机炫彩记录…</Text>
                </View>
              ) : null}
            </Panel>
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
  buttonRow: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  error: { color: t.colors.red, fontSize: font.meta, lineHeight: 18, marginTop: 8 },
  state: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  identity: { color: t.colors.ink, fontSize: font.body, fontWeight: '900' },
  detail: { color: t.colors.muted, fontSize: font.label, marginTop: 5, lineHeight: 17 },
  linkText: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '800' },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  busyText: { color: t.colors.muted, fontSize: font.label },
});
