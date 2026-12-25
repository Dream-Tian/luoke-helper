import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { captureFolderAvailable, checkCaptureFolder } from '../capture-folder';
import { useCaptureCheck, type useCapturePreview } from '../hooks/useCaptureFolder';
import { font, type Theme, useTheme, useThemedStyles } from '../theme';
import { ActionButton, Panel, SectionTitle } from './ui';

export function CaptureUpdateDot({ uid, capturedAt }: { uid: string; capturedAt?: number }) {
  const styles = useThemedStyles(makeStyles);
  const [pending, setPending] = useState(false);
  const request = useRef(0);
  const check = useCallback(async () => {
    const id = ++request.current;
    const next = await checkCaptureFolder('profile', uid, () => id === request.current, capturedAt);
    if (id === request.current) setPending(next.pending === true);
  }, [uid, capturedAt]);
  const cancel = useCallback(() => {
    request.current++;
    setPending(false);
  }, []);
  useCaptureCheck(check, cancel);

  return pending ? (
    <View pointerEvents="none" accessible accessibilityLabel="有新数据可更新" style={styles.updateDot} />
  ) : null;
}

export function CaptureFolderPanel({ capture, disabled }: {
  capture: ReturnType<typeof useCapturePreview>;
  disabled: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  if (!captureFolderAvailable) return null;
  const { status, working } = capture;
  const { folder, file } = status;
  const locked = working || disabled;
  const error = capture.error || status.error;
  return (
    <Panel style={styles.panel}>
      <SectionTitle title="自动检测" action={working
        ? <ActivityIndicator size="small" color={colors.primary} />
        : folder ? (
          <Pressable accessibilityRole="button" disabled={locked} hitSlop={8} onPress={capture.forget}>
            <Text style={styles.revoke}>解除授权</Text>
          </Pressable>
        ) : undefined} />
      {folder ? (
        <>
          <Text style={styles.name} numberOfLines={1} ellipsizeMode="middle">
            {file ? (capture.previewFile ? '正在预览 · ' : '当前账号最新 · ') : ''}{folder.name}{file ? ' / ' + file.name : ''}
          </Text>
          {working ? <Text style={styles.hint}>正在检查最新文件…</Text>
            : !error && !file ? <Text style={styles.hint}>没找到 .pcap 文件，请在 PCAPdroid 中使用「PCAP 文件」模式。</Text>
            : !error && !status.pending ? <Text style={styles.hint}>暂时没有新数据。</Text> : null}
          <View style={styles.buttons}>
            <ActionButton compact title={capture.previewFile ? '重新检测' : '读取最新'} disabled={locked} onPress={capture.refresh} />
            <ActionButton compact title={status.error ? '重新授权' : '更换文件夹'} tone="soft" disabled={locked} onPress={capture.choose} />
          </View>
        </>
      ) : (
        <>
          <Text style={styles.hint}>授权访问「下载 → PCAPdroid」后，助手会自动检测并预览当前账号最新的 .pcap 文件，确认后才更新。</Text>
          <ActionButton title="授权文件夹" disabled={locked} onPress={capture.choose} />
        </>
      )}
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
    </Panel>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  updateDot: {
    position: 'absolute', top: -3, right: -3, width: 11, height: 11, borderRadius: 6,
    backgroundColor: t.colors.red, borderWidth: 1.5, borderColor: t.colors.primaryPale,
  },
  name: { color: t.colors.inkSoft, fontSize: font.meta },
  revoke: { color: t.colors.muted, fontSize: font.meta, paddingVertical: 5 },
  panel: { gap: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { color: t.colors.muted, fontSize: font.meta, lineHeight: 18 },
  error: { color: t.colors.red, fontSize: font.meta, lineHeight: 18 },
});
