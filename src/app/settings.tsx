import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Page, PageHeader } from '../components/ui';
import { AccountPanel, LoginQrModal, MerchantAlertPanel } from '../components/SettingsPanels';
import { Theme, useThemedStyles } from '../theme';

export default function SettingsScreen() {
  const styles = useThemedStyles(makeStyles);
  return (
    <Page>
      <PageHeader title="设置" back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <MerchantAlertPanel />
        <AccountPanel />
      </ScrollView>
      <LoginQrModal />
    </Page>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 24, gap: 12 },
});