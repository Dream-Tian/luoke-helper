import { accountScreen, type AccountProps } from '../components/AccountScreen';
import React, { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { ActionButton, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { CheckIcon, CopyIcon, PasteIcon } from '../components/icons';
import { exportBackup, importBackup } from '../backup';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

export default accountScreen(BackupScreen);

function BackupScreen({ uid, scope }: AccountProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [exported, setExported] = useState('');
  const [exporting, setExporting] = useState(false);
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const doExport = async () => {
    setExporting(true);
    try {
      setExported(await exportBackup(uid, scope));
    } catch (error) {
      Alert.alert('导出失败', (error as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const copyExport = async () => {
    if (!exported) return;
    await Clipboard.setStringAsync(exported);
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1500);
  };

  const pasteImport = async () => {
    const text = await Clipboard.getStringAsync();
    if (!text || !text.trim()) { Alert.alert('提示', '剪贴板里没有可粘贴的内容。'); return; }
    setImportText(text);
    setPasted(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setPasted(false), 1500);
  };

  const doImport = () => {
    const text = importText.trim();
    if (!text) { Alert.alert('提示', '请先粘贴要导入的数据。'); return; }
    Alert.alert('导入并覆盖？', `导入将覆盖${uid ? ' UID ' + uid : '本机未绑定账号'} 的异色蛋与炫彩记录。旧版备份没有 UID，请确认归属后继续。`, [
      { text: '取消', style: 'cancel' },
      { text: '导入', style: 'destructive', onPress: () => void runImport(text) },
    ]);
  };

  const runImport = async (text: string) => {
    setImporting(true);
    try {
      const result = await importBackup(text, uid, scope);
      setImportText('');
      Alert.alert('导入完成', `异色蛋 ${result.eggs} 枚、炫彩 ${result.glass} 张已写入本机。`);
    } catch (error) {
      Alert.alert('导入失败', (error as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return <Page>
    <PageHeader title="数据导入导出" back />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Panel>
        <SectionTitle title="导出" detail={uid ? `当前 UID ${uid}` : '本机未绑定账号'} />
        <ActionButton title={exporting ? '生成中…' : '生成导出数据'} onPress={() => void doExport()} disabled={exporting} />
        {exported ? <View style={styles.exportWrap}>
          <Text selectable style={styles.exportText}>{exported}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="复制导出数据" onPress={() => void copyExport()} style={styles.clipButton}>
            {copied ? <CheckIcon size={15} color={colors.onPrimary} /> : <CopyIcon size={15} color={colors.onPrimary} />}
          </Pressable>
        </View> : null}
      </Panel>

      <Panel>
        <SectionTitle title="导入" detail="从另一台设备恢复" />
        <View style={styles.importWrap}>
          <TextInput
            style={styles.importBox}
            value={importText}
            onChangeText={setImportText}
            multiline
            placeholder="粘贴导出的数据…"
            placeholderTextColor={colors.subtle}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="从剪贴板粘贴" onPress={() => void pasteImport()} style={styles.clipButton}>
            {pasted ? <CheckIcon size={15} color={colors.onPrimary} /> : <PasteIcon size={15} color={colors.onPrimary} />}
          </Pressable>
        </View>
        <ActionButton title={importing ? '导入中…' : '导入并覆盖当前记录'} onPress={doImport} disabled={importing || !importText.trim()} />
      </Panel>
    </ScrollView>
  </Page>;
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4, gap: 10, paddingBottom: 24 },
  exportWrap: { marginTop: 12 },
  exportText: { color: t.colors.ink, fontSize: font.caption, lineHeight: 17, backgroundColor: t.colors.surface,
    borderRadius: radius.sm, borderWidth: 1, borderColor: t.colors.line, padding: 10, paddingBottom: 44, fontVariant: ['tabular-nums'] },
  importWrap: { marginBottom: 12 },
  importBox: { minHeight: 104, textAlignVertical: 'top', backgroundColor: t.colors.surface, color: t.colors.ink,
    borderRadius: radius.sm, borderWidth: 1, borderColor: t.colors.line, padding: 10, paddingBottom: 44, fontSize: font.meta,
    lineHeight: 18 },
  clipButton: { position: 'absolute', right: 8, bottom: 8, width: 38, height: 34, borderRadius: radius.pill,
    backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center' },
});
