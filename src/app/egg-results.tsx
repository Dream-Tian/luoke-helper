import { Redirect } from 'expo-router';

// 旧路由保留：历史记录/外部链接进入后统一在查蛋页内展示结果。
export default function EggResultsScreen() {
  return <Redirect href="/egg-query" />;
}
