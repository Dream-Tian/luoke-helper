export type ChangelogEntry = {
  version: string;
  date: string;
  notes: string[];
};

/** 从新到旧；设置页「更新记录」按这个顺序展示。 */
export const changelog: ChangelogEntry[] = [
  {
    version: '1.4.0',
    date: '2026-11-23',
    notes: [
      '查蛋鉴定结果改为当前页内嵌，不再跳转',
      '设置页显示版本号与更新记录',
      '新增全局搜索：精灵、技能、物品、蛋',
      '新增玩家名片与炫彩 / 异色收集排行榜',
      '新增 Android 桌面小组件（刷新倒计时 + 本轮稀有商品）',
    ],
  },
  { version: '1.3.0', date: '2026-11-23', notes: ['查蛋鉴定移到首页「更多功能」，查蛋页独立'] },
  { version: '1.2.0', date: '2026-11-23', notes: ['远行商人记录「显示更多」去掉剩余天数'] },
  { version: '1.1.0', date: '2026-11-23', notes: ['建立版本号规则：提交升小版本、推送升大版本'] },
  { version: '1.0.0', date: '2026-11-22', notes: ['远行商人提醒、记录与往期同步，异色蛋收集、查蛋鉴定等首批功能'] },
];
