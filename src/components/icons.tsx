import React from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme';

// 统一图标体系：中性底 + 深色线性（24×24、圆头描边）。
// 颜色默认取主题 ink，通过 color 属性可覆盖；不要在这里硬编码品牌色。

type IconProps = { size?: number; color?: string; strokeWidth?: number };

function useIconColor(color?: string): string {
  const { colors } = useTheme();
  return color ?? colors.ink;
}

function Base({ size = 24, color, strokeWidth = 1.7, children }: React.PropsWithChildren<IconProps>) {
  const stroke = useIconColor(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

// 家园入口沿用之前的实心房子图形（用户 2026-10-15 反馈：换成线性后不如之前好看）。
export function HomeIcon({ size = 18 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessibilityLabel="家园信息">
      <Path d="m3.5 13.6 12.4-10 12.6 10" fill="none" stroke={colors.primaryDark} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M6.5 12.9v14.3c0 .8.6 1.4 1.4 1.4h16.1c.8 0 1.4-.6 1.4-1.4V12.9L15.9 6 6.5 12.9Z" fill={colors.primaryDark} stroke={colors.primaryDark} strokeWidth={1.3} strokeLinejoin="round" />
      <Path d="M12.9 28.6v-8.1a3 3 0 0 1 6 0v8.1M9.4 15.1h3v3.1h-3zM19.5 15.1h3v3.1h-3z" fill={colors.primaryPale} stroke={colors.primaryPale} strokeWidth={1.2} strokeLinejoin="round" />
      <Path d="M22.8 5.7v5.2l3.5 2.8V5.7z" fill={colors.primaryDark} />
      <Path d="M22.2 5.4h4.8" fill="none" stroke={colors.primaryDark} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={9.1} cy={23.6} r={.8} fill={colors.primaryPale} />
    </Svg>
  );
}

// 功能入口图标：实心双色风格（与家园房子一致）——实心主体 + 浅色细节。
// 2026-10-15 定调：首页「更多功能」与「我的-常用功能」全部使用这一套。

export function SceneIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Rect x={4.4} y={5.6} width={23.2} height={20.8} rx={3.6} fill={colors.primaryDark} />
      <Path d="M15.9 6.4v19.2" stroke={colors.primaryPale} strokeWidth={2.2} />
      <Path d="M5.2 17.6h10.7" stroke={colors.primaryPale} strokeWidth={2.2} />
    </Svg>
  );
}

export function WorldIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Circle cx={16} cy={16} r={12.6} fill={colors.primaryDark} />
      <Ellipse cx={16} cy={16} rx={5.9} ry={12.2} stroke={colors.primaryPale} strokeWidth={2.1} fill="none" />
      <Path d="M4 16h24" stroke={colors.primaryPale} strokeWidth={2.1} />
    </Svg>
  );
}

export function BreedIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Path d="M16 27.5C14.8 27.5 5.5 21.2 3.2 15.4 1.2 10.3 4.6 5.5 9.7 5.5c2.6 0 5 1.4 6.3 3.6 1.3-2.2 3.7-3.6 6.3-3.6 5.1 0 8.5 4.8 6.5 9.9C26.5 21.2 17.2 27.5 16 27.5Z" fill={colors.primaryDark} />
      <Path d="M10.4 11.2c-1.6-.3-3.2.7-3.7 2.2" stroke={colors.primaryPale} strokeWidth={1.9} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export function ShinyEggIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Path d="M16 4.2C10.2 4.2 5.2 12.8 5.2 18.8c0 5.7 4.8 9.4 10.8 9.4s10.8-3.7 10.8-9.4C26.8 12.8 21.8 4.2 16 4.2Z" fill={colors.primaryDark} />
      <Path d="M16 12.8l1.8 4.3 4.3 1.8-4.3 1.8-1.8 4.3-1.8-4.3-4.3-1.8 4.3-1.8Z" fill={colors.primaryPale} />
    </Svg>
  );
}

export function GlassIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Path d="M13 3.2l2.6 6.8 6.8 2.6-6.8 2.6L13 22l-2.6-6.8L3.6 12.6 10.4 10Z" fill={colors.primaryDark} />
      <Path d="M23.4 16.6l1.6 4.2 4.2 1.6-4.2 1.6-1.6 4.2-1.6-4.2-4.2-1.6 4.2-1.6Z" fill={colors.primaryDark} />
    </Svg>
  );
}

export function NewsIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Path d="M5.6 12.2v7.6a2.1 2.1 0 0 0 2.1 2.1h2.2l5.7 4.2V5.9l-5.7 4.2H7.7a2.1 2.1 0 0 0-2.1 2.1Z" fill={colors.primaryDark} />
      <Path d="M19.8 11.2a6.6 6.6 0 0 1 0 9.6" stroke={colors.primaryDark} strokeWidth={2.3} fill="none" strokeLinecap="round" />
      <Path d="M23.6 7.3a11.3 11.3 0 0 1 0 17.4" stroke={colors.primaryDark} strokeWidth={2.3} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export function BackupIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Rect x={4} y={5} width={24} height={22} rx={5} fill={colors.primaryDark} />
      <Path d="M7.5 12.5h10M14.5 9.5l3 3-3 3" stroke={colors.primaryPale} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M24.5 19.5h-10M17.5 16.5l-3 3 3 3" stroke={colors.primaryPale} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function SizeIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Rect x={4} y={12.6} width={24} height={6.8} rx={2.2} fill={colors.primaryDark} />
      <Path d="M8 12.6v3.2M12 12.6v4.4M16 12.6v3.2M20 12.6v4.4M24 12.6v3.2" stroke={colors.primaryPale} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

// 兑换码入口：票券造型 + 撕口虚线，右侧一枚圆点当作兑奖章。
export function TicketIcon({ size = 26 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" pointerEvents="none">
      <Rect x={3.4} y={8.6} width={25.2} height={14.8} rx={3.6} fill={colors.primaryDark} />
      <Path d="M20.4 9.4v13.2" stroke={colors.primaryPale} strokeWidth={1.5} strokeDasharray="2 2.4" />
      <Path d="M7.2 13.4h9M7.2 17h6" stroke={colors.primaryPale} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={24.4} cy={16} r={2.3} fill={colors.primaryPale} />
    </Svg>
  );
}

export function RefreshIcon({ size, color, strokeWidth = 1.9 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="M19.8 7.4v4.6h-4.6" />
      <Path d="M19.3 11.7a7.3 7.3 0 1 0-1.8 5.7" />
    </Base>
  );
}

export function ArrowUpIcon({ size = 18, color, strokeWidth = 2 }: IconProps) {
  return <Base size={size} color={color} strokeWidth={strokeWidth}><Path d="M12 19V5" /><Path d="m5 12 7-7 7 7" /></Base>;
}

export function CalendarIcon({ size = 18, color, strokeWidth = 1.7 }: IconProps) {
  return <Base size={size} color={color} strokeWidth={strokeWidth}>
    <Rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <Path d="M8 3.5V7M16 3.5V7M3.5 10h17" />
  </Base>;
}

export function HistoryIcon({ size = 18, color, strokeWidth = 1.7 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="M4.2 12a7.8 7.8 0 1 0 2.3-5.5" />
      <Path d="M4.2 4.8v3.9h3.9" />
      <Path d="M12 7.8v4.7l3 1.8" />
    </Base>
  );
}

export function TrashIcon({ size = 18, color, strokeWidth = 1.7 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="M4 7h16" />
      <Path d="M9.5 7V4.7h5V7" />
      <Path d="m6.4 7 .8 12.2c.05.7.63 1.3 1.4 1.3h6.8c.77 0 1.35-.6 1.4-1.3L17.6 7" />
      <Path d="M10 11v5.4M14 11v5.4" />
    </Base>
  );
}

export function SearchIcon({ size = 18, color, strokeWidth = 2 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Circle cx={10.6} cy={10.6} r={6.6} />
      <Path d="m15.6 15.6 4.4 4.4" />
    </Base>
  );
}

// 远行商人提醒入口：铃铛 + 提示点。
export function BellIcon({ size = 17, color, strokeWidth = 1.8 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="M6.4 10.2a5.6 5.6 0 0 1 11.2 0c0 3 .7 4.6 1.5 5.6H4.9c.8-1 1.5-2.6 1.5-5.6Z" />
      <Path d="M9.8 18.8a2.4 2.4 0 0 0 4.4 0" />
    </Base>
  );
}

export function CopyIcon({ size = 16, color, strokeWidth = 1.8 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Rect x={8.5} y={8.5} width={11} height={11} rx={2.2} />
      <Path d="M6 14.5V6a2 2 0 0 1 2-2h6.5" />
    </Base>
  );
}

export function PasteIcon({ size = 16, color, strokeWidth = 1.8 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Rect x={5} y={5.5} width={14} height={14.5} rx={2.2} />
      <Path d="M9 5.5V4a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 4v1.5" />
    </Base>
  );
}

export function CheckIcon({ size = 16, color, strokeWidth = 2.2 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="m5 12.5 4.5 4.5L19 7" />
    </Base>
  );
}

export function BackChevron({ size = 20, color, strokeWidth = 2.1 }: IconProps) {
  return (
    <Base size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="m13.4 5-6.4 6.5 6.4 6.5" />
    </Base>
  );
}

export function ChevronRight({ size = 16, color }: IconProps) {
  const { colors } = useTheme();
  const stroke = color ?? colors.muted;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
      <Path d="m9.2 5.6 6.2 6.4-6.2 6.4" />
    </Svg>
  );
}

export function MoreDots({ size = 22, color, compact = false }: IconProps & { compact?: boolean }) {
  const { colors } = useTheme();
  const fill = color ?? colors.ink;
  return (
    <Svg width={size} height={compact ? size * 0.42 : size} viewBox="0 0 24 10" pointerEvents="none">
      <Circle cx={3.4} cy={5} r={1.8} fill={fill} />
      <Circle cx={12} cy={5} r={1.8} fill={fill} />
      <Circle cx={20.6} cy={5} r={1.8} fill={fill} />
    </Svg>
  );
}

export function EggGlyph({ size = 40, color }: IconProps) {
  const { colors } = useTheme();
  const stroke = color ?? colors.primaryDark;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" pointerEvents="none">
      <Path d="M20 5.5c6.8 0 12.5 10.4 12.5 17.6 0 6.9-5.6 11.4-12.5 11.4S7.5 30 7.5 23.1C7.5 15.9 13.2 5.5 20 5.5Z" fill={colors.primarySoft} stroke={stroke} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M14.5 23.5c.3 2.6 2 4.6 4.4 5.3" fill="none" stroke={colors.card} strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M24.6 10.2c1.8 2.3 3.1 5 3.8 7.6" fill="none" stroke={colors.primaryBorder} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

export function PlayerCardIcon({ size = 26, color, strokeWidth = 1.7 }: IconProps) {
  return <Base size={size} color={color} strokeWidth={strokeWidth}>
    <Rect x="3" y="4.5" width="18" height="15" rx="3" />
    <Circle cx="9" cy="10.5" r="2.2" />
    <Path d="M5.8 16.2c.4-1.6 1.7-2.5 3.2-2.5s2.8.9 3.2 2.5" />
    <Path d="M14.8 9.5h3.6M14.8 13h3.6M14.8 16.5h2.2" />
  </Base>;
}

export function TabHomeIcon({ size = 23, active = false }: { size?: number; active?: boolean }) {
  const { colors } = useTheme();
  const color = active ? colors.primary : colors.muted;
  const fill = active ? colors.primarySoft : colors.surfaceMuted;
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Path d="M6 11.4V21a2.2 2.2 0 0 0 2.2 2.2h11.6A2.2 2.2 0 0 0 22 21v-9.6L14 4.6Z" fill={fill} stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="m3.4 12.5 9.2-7.7a2.2 2.2 0 0 1 2.8 0l9.2 7.7" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M11.2 23.2v-5a2.8 2.8 0 0 1 5.6 0v5" fill={colors.card} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Rect x={11.7} y={9.5} width={4.6} height={3.4} rx={1.1} fill={color} />
    </Svg>
  );
}

export function TabMineIcon({ size = 23, active = false }: { size?: number; active?: boolean }) {
  const { colors } = useTheme();
  const color = active ? colors.primary : colors.muted;
  const fill = active ? colors.primarySoft : colors.surfaceMuted;
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Rect x={3.8} y={5.4} width={20.4} height={17.2} rx={4.6} fill={fill} stroke={color} strokeWidth={1.9} />
      <Circle cx={10} cy={11.2} r={2.4} fill={color} />
      <Path d="M6.7 18v-.5a3.3 3.3 0 0 1 6.6 0v.5Z" fill={color} />
      <Path d="M17 10.8h3.5M17 15h3.5M17 19.2h2" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}
