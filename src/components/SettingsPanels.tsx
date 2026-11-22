import React from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useAccount } from '../context/AppContext';
import { useMerchantAlert } from '../context/MerchantAlertContext';
import { ALERT_DURATIONS } from '../merchant-alert';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { ActionButton, Chip, Panel, SectionTitle } from './ui';

function alertStatusText(supported: boolean, status: ReturnType<typeof useMerchantAlert>['status']): string {
  if (!supported) return '当前运行环境没有本地通知模块（iOS 与 Expo Go 不支持）：流体云提醒需要 Android 安装包。';
  if (!status.permissionGranted) return '通知权限未开启：点「通知设置」允许通知后才会弹出提醒。';
  if (!status.liveSupported) {
    return `当前系统是 Android ${status.sdkInt}（低于 Android 16）：提醒会以普通通知显示，ColorOS 16 及以上才会进入流体云。`;
  }
  const device = [status.manufacturer, `Android ${status.sdkInt}`].filter(Boolean).join(' · ');
  return `流体云已就绪（${device}）：稀有商品上架时以胶囊卡片提醒，到达设定时间自动收起。`;
}

export function MerchantAlertPanel() {
  const styles = useThemedStyles(makeStyles);
  const {
    settings, status, supported, backgroundReady, message,
    setEnabled, setDuration, dismissAlert, openSystemSettings,
  } = useMerchantAlert();

  return (
    <Panel style={styles.panel}>
      <SectionTitle
        title="远行商人提醒"
        action={<Text style={[styles.state, settings.enabled && styles.stateOn]}>{settings.enabled ? '已开启' : '已关闭'}</Text>}
      />
      <Text style={styles.note}>
        棱镜球、国王球、祝福项坠、炫彩蛋上架时发一条通知；ColorOS 16 及以上会以流体云胶囊显示。
      </Text>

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

      <Text style={styles.alertStatus}>{alertStatusText(supported, status)}</Text>
      {supported ? (
        <Text style={styles.alertStatus}>
          {settings.enabled
            ? `后台检查：${backgroundReady ? '已安排，系统大约每 15 分钟检查一次' : '未排入计划'}（需允许「自启动 / 后台运行」，清掉后台会暂停到下次打开应用）。`
            : '关闭提醒后不会在后台检查商品。'}
        </Text>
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
      <Text style={styles.note}>游戏账号登录为可选功能，家园和窝宠查询只需绑定 UID。</Text>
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
              <QRCode value={qrDisplay.value} size={214} backgroundColor="#fff" color={colors.ink} />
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

const makeStyles = (t: Theme) => StyleSheet.create({
  panel: { gap: 0 },
  state: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  stateOn: { color: t.colors.green },
  note: { color: t.colors.muted, fontSize: font.label, lineHeight: 16, marginTop: 7 },
  message: { color: t.colors.primaryDark, fontSize: font.label, lineHeight: 16, marginTop: 7 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, backgroundColor: t.colors.surfaceMuted, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 },
  switchLabel: { color: t.colors.ink, fontSize: font.label, fontWeight: '800' },
  switch: { width: 42, height: 24, borderRadius: 12, backgroundColor: t.colors.line, padding: 2, justifyContent: 'center' },
  switchOn: { backgroundColor: t.colors.primary },
  switchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', ...t.shadows.card },
  switchKnobOn: { alignSelf: 'flex-end' },
  subLabel: { color: t.colors.ink, fontSize: font.label, fontWeight: '800', marginTop: 14 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  alertStatus: { color: t.colors.muted, fontSize: font.caption, lineHeight: 16, marginTop: 12 },
  qrBackdrop: { flex: 1, backgroundColor: t.colors.backdrop, alignItems: 'center', justifyContent: 'center', padding: 18 },
  qrSheet: { width: '100%', maxWidth: 390, backgroundColor: t.colors.card, borderRadius: radius.xl, padding: 20, alignItems: 'center', ...t.shadows.overlay },
  qrTitle: { color: t.colors.ink, fontSize: font.display, fontWeight: '900' },
  qrSubtitle: { color: t.colors.muted, fontSize: font.meta, marginTop: 6, textAlign: 'center' },
  qrFrame: { width: '100%', minHeight: 238, marginVertical: 15, backgroundColor: t.colors.surface, borderColor: t.colors.primaryBorder, borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', padding: 10 },
  qrImage: { width: 214, height: 214 },
  qrMessage: { color: t.colors.muted, minHeight: 32, fontSize: font.meta, lineHeight: 17, textAlign: 'center', marginBottom: 9 },
});