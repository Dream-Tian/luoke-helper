import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { removeLocalAccount } from '../account-data';
import { ActionButton, Page, PageHeader, Panel, SectionTitle } from '../components/ui';
import { useLocalProfile } from '../hooks/useLocalProfile';
import { selectAccount } from '../local-profile-store';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';

export default function AccountsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { store, uid, error, reload } = useLocalProfile();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const saved = store?.uids.includes(draft);

  const activate = async (next: string) => {
    if (busy) return;
    setMessage('');
    setBusy(true);
    try {
      await selectAccount(next);
      router.dismissTo('/mine');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : '账号保存失败，请重试。');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (target: string) => {
    setBusy(true);
    setMessage('');
    try {
      await removeLocalAccount(target);
    } catch {
      Alert.alert('未能完整删除', '部分本地数据可能已删除，请检查设备存储后重试。');
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = (target: string) => {
    const next = store?.uids.find(item => item !== target);
    const change = uid !== target ? '' : next ? `删除后将使用 UID ${next}。` : '删除后将没有当前账号。';
    Alert.alert(`删除 UID ${target} 的本地档案？`,
      `将永久删除该账号在本机的角色、家园、异色蛋、收集时间线和炫彩记录。游戏内数据不受影响。${change}`, [
        { text: '取消', style: 'cancel' },
        { text: '删除', style: 'destructive', onPress: () => void remove(target) },
      ]);
  };

  return <Page>
    <PageHeader title="账号管理" back />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
      {error ? <Panel>
        <Text style={styles.error}>{error}</Text>
        <ActionButton title="重试" onPress={() => void reload()} />
      </Panel> : !store ? <ActivityIndicator color={colors.primary} /> : <>
        <Panel>
          <SectionTitle title="添加账号" />
          <View style={styles.row}>
            <TextInput style={styles.input} value={draft} editable={!busy}
              keyboardType="number-pad" placeholder="输入游戏 UID" placeholderTextColor={colors.subtle}
              accessibilityLabel="游戏 UID" onChangeText={text => { setDraft(text.trim()); setMessage(''); }} />
            <ActionButton compact title={saved ? '使用此账号' : '添加并使用'} disabled={!draft || busy} onPress={() => void activate(draft)} />
          </View>
          {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
          <Text style={styles.note}>家园查询和排行榜使用当前 UID。抓包只能更新当前账号，切换账号不会合并数据。</Text>
          {!store.uids.length && <Text style={styles.note}>首次添加的账号会沿用本机已有的异色蛋和炫彩收藏。</Text>}
        </Panel>
        {store.uids.length > 0 && <Panel>
          <SectionTitle title="已保存的账号" detail={`${store.uids.length} 个`} />
          {store.uids.map(item => {
            const profile = store.profiles[item];
            const active = item === uid;
            return <View key={item} style={[styles.account, active && styles.active]}>
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={1}>{profile?.name || (profile ? '未命名玩家' : '待导入档案')}</Text>
                <Text selectable style={styles.uid}>UID {item}</Text>
              </View>
              {active ? <Text style={styles.current}>使用中</Text> :
                <ActionButton title="切换" compact tone="soft" disabled={busy} onPress={() => void activate(item)} />}
              <Pressable accessibilityRole="button" accessibilityLabel={`删除 UID ${item} 的本地档案`}
                disabled={busy} onPress={() => confirmRemove(item)} style={styles.deleteButton}>
                <Text style={styles.deleteText}>删除</Text>
              </Pressable>
            </View>;
          })}
        </Panel>}
      </>}
    </ScrollView>
  </Page>;
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { padding: 12, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 10, borderWidth: 1, borderColor: t.colors.line, borderRadius: radius.sm, backgroundColor: t.colors.surface, color: t.colors.ink, fontSize: font.body },
  note: { color: t.colors.muted, fontSize: font.meta, lineHeight: 19, marginTop: 10 },
  error: { color: t.colors.red, fontSize: font.body, marginVertical: 8 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 10, paddingVertical: 9, marginTop: 10, borderRadius: radius.sm, backgroundColor: t.colors.surface },
  active: { backgroundColor: t.colors.primaryPale },
  info: { flex: 1, gap: 4 },
  name: { color: t.colors.ink, fontSize: font.subtitle, fontWeight: '800' },
  uid: { color: t.colors.muted, fontSize: font.meta },
  current: { color: t.colors.primaryDark, fontSize: font.body, fontWeight: '800', paddingHorizontal: 6 },
  deleteButton: { minWidth: 46, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  deleteText: { color: t.colors.red, fontSize: font.body },
});
