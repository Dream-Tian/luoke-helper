import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { Page, PageHeader } from '../components/ui';
import { AccountPanel, LoginQrModal, MerchantAlertPanel } from '../components/SettingsPanels';
import { font, Theme, useThemedStyles } from '../theme';

export default function SettingsScreen() {
  const styles = useThemedStyles(makeStyles);
  return (
    <Page>
      <PageHeader title="设置" back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <MerchantAlertPanel />
        <AccountPanel />
        <Text style={styles.footnote}>查询结果取决于上游接口权限及游戏在线状态。</Text>
      </ScrollView>
      <LoginQrModal />
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 30, gap: 12 },
  footnote: { color: t.colors.subtle, fontSize: font.caption, lineHeight: 15, textAlign: 'center', marginTop: 4 },
});