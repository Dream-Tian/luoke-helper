import React, { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useAccount } from '../context/AppContext';
import { useMerchantAlert } from '../context/MerchantAlertContext';
import { ALERT_DURATIONS } from '../merchant-alert';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { ActionButton, Chip, Panel, SectionTitle } from './ui';
import { openBatterySettings, requestWidgetPin } from '../../modules/merchant-alert';
import appConfig from '../../app.json';
import { changelog } from '../data/changelog';

export function MerchantAlertPanel() {
  const styles = useThemedStyles(makeStyles);
  const {
    settings, status, supported, message,
    setEnabled, setDuration, dismissAlert, openSystemSettings,
  } = useMerchantAlert();

  return (
    <Panel style={styles.panel}>
      <SectionTitle
        title="远行商人提醒"
        action={<Text style={[styles.state, settings.enabled && styles.stateOn]}>{settings.enabled ? '已开启' : '已关闭'}</Text>}
      />

      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="远行商人稀有商品提醒"
        accessibilityState={{ checked: settings.enabled }}
        onPress={() => void setEnabled(!settings.enabled)}
        style={styles.switchRow}>
        <Text style={styles.switchLabel}>开启提醒</Text>
        <View style={[styles.switch, settings.enabled && styles.switchOn]}>
          <View style={[styles.switchKnob, settings.enabled && styles.switchKnobOn]} />
        </View>
      </Pressable>

      <View style={styles.batteryRow}>
        <Text style={styles.batteryLabel}>后台运行</Text>
        <ActionButton title="系统设置" tone="quiet" compact onPress={openBatterySettings} />
      </View>

      <Text style={styles.subLabel}>提醒存续时间</Text>
      <View style={styles.chipRow}>
        {ALERT_DURATIONS.map((minutes) => (
          <Chip
            key={minutes}
            label={`${minutes} 分钟`}
            selected={settings.durationMinutes === minutes}
            onPress={() => void setDuration(minutes)}
          />
        ))}
      </View>

      {!supported ? (
        <Text style={styles.warning}>当前环境不支持本地通知，提醒仅在 Android 安装包可用。</Text>
      ) : !status.permissionGranted ? (
        <Text style={styles.warning}>通知权限未开启，点「通知设置」允许后才会提醒。</Text>
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <View style={styles.actionRow}>
        {supported && !status.permissionGranted
          ? <ActionButton title="通知设置" tone="quiet" compact onPress={openSystemSettings} />
          : null}
        {status.shown
          ? <ActionButton title="收起通知" tone="quiet" compact onPress={dismissAlert} />
          : null}
      </View>
    </Panel>
  );
}

export function AccountPanel() {
  const styles = useThemedStyles(makeStyles);
  const {
    ready, apiKeyConfigured, loggedIn, loginBusy, authMessage, beginLogin, logout,
  } = useAccount();
  const stateLabel = loggedIn ? '已登录' : apiKeyConfigured ? '未登录（可选）' : '未配置';

  return (
    <Panel style={styles.panel}>
      <SectionTitle
        title="游戏账号"
        action={<Text style={[styles.state, loggedIn && styles.stateOn]}>{stateLabel}</Text>}
      />
      <View style={styles.actionRow}>
        <ActionButton title="微信扫码" tone="soft" onPress={() => void beginLogin('wechat')} compact disabled={!ready || !apiKeyConfigured || loginBusy} />
        <ActionButton title="QQ 扫码" tone="soft" onPress={() => void beginLogin('qq')} compact disabled={!ready || !apiKeyConfigured || loginBusy} />
        {loggedIn ? <ActionButton title="退出登录" tone="quiet" onPress={() => void logout()} compact /> : null}
      </View>
      {authMessage ? <Text style={styles.message}>{authMessage}</Text> : null}
    </Panel>
  );
}

export function LoginQrModal() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { loginBusy, qrModalVisible, qrDisplay, qrTitle, qrMessage, closeQrModal } = useAccount();

  return (
    <Modal visible={qrModalVisible} transparent animationType="fade" onRequestClose={closeQrModal}>
      <View style={styles.qrBackdrop}>
        <View style={styles.qrSheet}>
          <Text style={styles.qrTitle}>{qrTitle}</Text>
          <Text style={styles.qrSubtitle}>请使用对应的手机应用扫码并确认登录。</Text>
          <View style={styles.qrFrame}>
            {qrDisplay?.mode === 'image' ? (
              <Image source={{ uri: qrDisplay.value }} style={styles.qrImage} resizeMode="contain" />
            ) : qrDisplay?.mode === 'code' ? (
              <QRCode value={qrDisplay.value} size={214} backgroundColor="#fff" color="#111111" quietZone={8} />
            ) : loginBusy ? (
              <ActivityIndicator size="large" color={colors.primary} />
            ) : (
              <Text style={styles.note}>二维码暂不可用</Text>
            )}
          </View>
          <Text style={styles.qrMessage}>{qrMessage}</Text>
          <ActionButton title={loginBusy ? '取消' : '关闭'} tone="quiet" onPress={closeQrModal} />
        </View>
      </View>
    </Modal>
  );
}


export function AboutPanel() {
  const styles = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const version = appConfig.expo.version;
  return (
    <Panel style={styles.panel}>
      <SectionTitle title="关于" />
      <View style={styles.aboutRow}>
        <Text style={styles.aboutVersion}>洛克助手 · {version}</Text>
        <View style={styles.aboutLinks}>
          <Pressable accessibilityRole="button" accessibilityLabel="添加桌面小组件" hitSlop={8} onPress={() => { requestWidgetPin(); }} style={({ pressed }) => [styles.aboutLink, pressed && styles.aboutLinkPressed]}>
            <Text style={styles.aboutLinkText}>添加小组件</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="查看更新记录" hitSlop={8} onPress={() => setOpen(true)} style={({ pressed }) => [styles.aboutLink, pressed && styles.aboutLinkPressed]}>
            <Text style={styles.aboutLinkText}>更新记录</Text>
          </Pressable>
        </View>
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.aboutBackdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="关闭更新记录" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View accessibilityViewIsModal style={styles.changelogSheet}>
            <Text style={styles.changelogTitle}>更新记录</Text>
            <ScrollView style={styles.changelogList} showsVerticalScrollIndicator={false}>
              {changelog.map((entry) => (
                <View key={entry.version} style={styles.changelogEntry}>
                  <View style={styles.changelogHeading}>
                    <Text style={styles.changelogVersion}>{entry.version}</Text>
                    <Text style={styles.changelogDate}>{entry.date}</Text>
                  </View>
                  {entry.notes.map((note) => <Text key={note} style={styles.changelogNote}>· {note}</Text>)}
                </View>
              ))}
            </ScrollView>
            <ActionButton title="关闭" onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </Panel>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  panel: { gap: 0 },
  aboutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  aboutLinks: { flexDirection: 'row', gap: 7 },
  aboutVersion: { color: t.colors.ink, fontSize: font.body, fontWeight: '800', fontVariant: ['tabular-nums'] },
  aboutLink: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: t.colors.surfaceMuted },
  aboutLinkPressed: { opacity: 0.7 },
  aboutLinkText: { color: t.colors.primaryDark, fontSize: font.label, fontWeight: '800' },
  aboutBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  changelogSheet: { width: '100%', maxWidth: 380, maxHeight: '72%', backgroundColor: t.colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: t.colors.lineSoft, padding: 18, gap: 10, ...t.shadows.overlay },
  changelogTitle: { color: t.colors.ink, fontSize: font.title, fontWeight: '900' },
  changelogList: { flexGrow: 0 },
  changelogEntry: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.line },
  changelogHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  changelogVersion: { color: t.colors.ink, fontSize: font.body, fontWeight: '900', fontVariant: ['tabular-nums'] },
  changelogDate: { color: t.colors.subtle, fontSize: font.caption, fontWeight: '600' },
  changelogNote: { color: t.colors.muted, fontSize: font.label, lineHeight: 18, marginTop: 5 },
  state: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  stateOn: { color: t.colors.green },
  note: { color: t.colors.muted, fontSize: font.label, lineHeight: 16, marginTop: 7 },
  message: { color: t.colors.primaryDark, fontSize: font.label, lineHeight: 16, marginTop: 7 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, backgroundColor: t.colors.surfaceMuted, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 },
  switchLabel: { color: t.colors.ink, fontSize: font.label, fontWeight: '800' },
  batteryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  batteryLabel: { color: t.colors.ink, fontSize: font.label, fontWeight: '800' },
  switch: { width: 42, height: 24, borderRadius: 12, backgroundColor: t.colors.line, padding: 2, justifyContent: 'center' },
  switchOn: { backgroundColor: t.colors.primary },
  switchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', ...t.shadows.card },
  switchKnobOn: { alignSelf: 'flex-end' },
  subLabel: { color: t.colors.ink, fontSize: font.label, fontWeight: '800', marginTop: 14 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  warning: { color: t.colors.muted, fontSize: font.caption, lineHeight: 16, marginTop: 12 },
  qrBackdrop: { flex: 1, backgroundColor: t.colors.backdrop, alignItems: 'center', justifyContent: 'center', padding: 18 },
  qrSheet: { width: '100%', maxWidth: 390, backgroundColor: t.colors.card, borderRadius: radius.xl, padding: 20, alignItems: 'center', ...t.shadows.overlay },
  qrTitle: { color: t.colors.ink, fontSize: font.display, fontWeight: '900' },
  qrSubtitle: { color: t.colors.muted, fontSize: font.meta, marginTop: 6, textAlign: 'center' },
  qrFrame: { width: '100%', minHeight: 238, marginVertical: 15, backgroundColor: t.colors.surface, borderColor: t.colors.primaryBorder, borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', padding: 10 },
  qrImage: { width: 214, height: 214 },
  qrMessage: { color: t.colors.muted, minHeight: 32, fontSize: font.meta, lineHeight: 17, textAlign: 'center', marginBottom: 9 },
});