import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Page, PageHeader } from '../components/ui';
import { EggQueryPanel } from '../components/EggQueryPanel';

export default function EggQueryScreen() {
  const insets = useSafeAreaInsets();
  return (
    <Page>
      <PageHeader title="查蛋鉴定" back />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        <EggQueryPanel onSuccess={() => router.push('/egg-results')} />
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4 },
});
