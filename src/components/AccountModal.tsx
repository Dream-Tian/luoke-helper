import React, { useEffect } from 'react';
import { ActivityIndicator, BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccount, useSettingsActions, useSettingsVisible } from '../context/AppContext';
import { font, radius, Theme, useTheme, useThemedStyles } from '../theme';
import { ActionButton } from './ui';

export function AccountModal() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const {
    ready, apiKeyConfigured, loggedIn, loginBusy, authMessage, beginLogin, logout,
    qrModalVisible, qrDisplay, qrTitle, qrMessage, closeQrModal,
  } = useAccount();
  const settingsVisible = useSettingsVisible();
  const { closeSettings } = useSettingsActions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!settingsVisible || qrModalVisible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSettings();
      return true;
    });
    return () => subscription.remove();
  }, [settingsVisible, qrModalVisible, closeSettings]);

  return (
    <>
      {settingsVisible ? (
        <View accessibilityViewIsModal style={[styles.modalRoot, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="点击收起账号面板"
            onPress={closeSettings}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeading}>
              <Text style={styles.title}>账号设置</Text>
              <Pressable accessibilityRole="button" onPress={closeSettings} style={styles.closeButton}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={styles.loginHeading}>
                <Text style={styles.label}>游戏账号</Text>
                <Text style={[styles.loginState, loggedIn && styles.loginStateOn]}>{loggedIn ? '已登录' : apiKeyConfigured ? '未登录（可选）' : '未配置'}</Text>
              </View>
              <Text style={styles.note}>游戏账号登录为可选功能，家园和窝宠查询只需绑定 UID。</Text>
              <View style={styles.loginActions}>
                <ActionButton title="微信扫码" tone="soft" onPress={() => { closeSettings(); void beginLogin('wechat'); }} compact disabled={!ready || !apiKeyConfigured || loginBusy} />
                <ActionButton title="QQ 扫码" tone="soft" onPress={() => { closeSettings(); void beginLogin('qq'); }} compact disabled={!ready || !apiKeyConfigured || loginBusy} />
                {loggedIn ? <ActionButton title="退出登录" tone="quiet" onPress={() => void logout()} compact /> : null}
              </View>
              {authMessage ? <Text style={styles.message}>{authMessage}</Text> : null}
              <Text style={styles.disclaimer}>查询结果取决于上游接口权限及游戏在线状态。</Text>
            </ScrollView>
          </View>
        </View>
      ) : null}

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
    </>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  modalRoot: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', zIndex: 10 },
  sheet: { maxHeight: '86%', backgroundColor: t.colors.card, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 19, paddingBottom: 28, borderWidth: 1, borderColor: t.colors.line, ...t.shadows.overlay },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: t.colors.line, alignSelf: 'center', marginTop: -7, marginBottom: 13 },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 19 },
  title: { color: t.colors.ink, fontSize: font.display, fontWeight: '900' },
  closeButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: t.colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: t.colors.muted, fontSize: 25, lineHeight: 28, marginTop: -3 },
  label: { color: t.colors.ink, fontSize: 14, fontWeight: '800' },
  note: { color: t.colors.muted, fontSize: font.label, lineHeight: 16, marginTop: 7 },
  message: { color: t.colors.primaryDark, fontSize: font.label, lineHeight: 16, marginTop: 7 },
  loginHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  loginState: { color: t.colors.muted, fontSize: font.label, fontWeight: '700' },
  loginStateOn: { color: t.colors.green },
  loginActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  disclaimer: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 15, marginTop: 18 },
  qrBackdrop: { flex: 1, backgroundColor: t.colors.backdrop, alignItems: 'center', justifyContent: 'center', padding: 18 },
  qrSheet: { width: '100%', maxWidth: 390, backgroundColor: t.colors.card, borderRadius: radius.xl, padding: 20, alignItems: 'center', ...t.shadows.overlay },
  qrTitle: { color: t.colors.ink, fontSize: font.display, fontWeight: '900' },
  qrSubtitle: { color: t.colors.muted, fontSize: font.meta, marginTop: 6, textAlign: 'center' },
  qrFrame: { width: '100%', minHeight: 238, marginVertical: 15, backgroundColor: t.colors.surface, borderColor: t.colors.primaryBorder, borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', padding: 10 },
  qrImage: { width: 214, height: 214 },
  qrMessage: { color: t.colors.muted, minHeight: 32, fontSize: font.meta, lineHeight: 17, textAlign: 'center', marginBottom: 9 },
});
