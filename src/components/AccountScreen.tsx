import React from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { router } from 'expo-router';
import { useLocalProfile } from '../hooks/useLocalProfile';
import { collectionScope } from '../local-profile-store';
import { useTheme } from '../theme';
import { ActionButton, Page, PageHeader, Panel } from './ui';

export type AccountProps = { uid: string; scope: string };

// 账号变化时丢弃页面中的预览、编辑草稿和旧请求状态，避免用旧数据覆盖新账号。
export function accountScreen(Screen: React.ComponentType<AccountProps>, requireUid = false) {
  return function AccountScreen() {
    const { store, uid, error, reload } = useLocalProfile();
    const { colors } = useTheme();
    if (store && (uid || !requireUid)) {
      return <Screen key={uid} uid={uid} scope={collectionScope(store)} />;
    }
    return <Page>
      <PageHeader title="当前账号" back />
      <Panel>
        {error ? <>
          <Text style={{ color: colors.ink }}>{error}</Text>
          <ActionButton title="重试" onPress={() => void reload()} />
        </> : !store ? <ActivityIndicator color={colors.primary} /> : <>
          <Text style={{ color: colors.ink, marginBottom: 12 }}>请先添加账号，再导入该 UID 的数据。</Text>
          <ActionButton title="添加账号" onPress={() => router.push('/accounts')} />
        </>}
      </Panel>
    </Page>;
  };
}
