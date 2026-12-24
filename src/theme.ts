import { createContext, useContext, useMemo } from 'react';

// ---------------------------------------------------------------------------
// 色板：整体走中性黑白色系（2026-10-15 定调"纯黑纯白"）。
// 语义色（金=奖牌/重点、绿=繁殖/状态、玫红=雌性、红=错误）与功能入口的
// 彩色图标底色（tile*）保留。所有颜色只从这里取，不要在页面里硬编码 hex。
// ---------------------------------------------------------------------------

export const collectionColors = {
  paper: '#fffbf3', night: '#101a27', white: '#fff',
  eggInk: '#123d31', eggAccent: '#126443', eggLight: '#84e3bb',
  track: '#ceded4', jade: '#146747',
  glassInk: '#21265a', indigo: '#5141ac', glassLight: '#c3baff', lavender: '#eeeaff',
};

export const lightColors = {
  ink: '#17181A',
  inkSoft: '#3F4145',
  muted: '#6F7378',
  subtle: '#9CA0A5',
  page: '#F5F5F6',
  card: '#FFFFFF',
  cardGlass: '#F6F6F7',
  cardGlassBorder: '#D9D9DC',
  surface: '#F7F7F8',
  surfaceMuted: '#EFEFF1',
  line: '#E5E5E7',
  lineSoft: '#EFEFF1',
  primary: '#202124',
  primaryDark: '#26282B',
  primaryPressed: '#000000',
  primarySoft: '#ECECEE',
  primaryPale: '#F6F6F7',
  primaryBorder: '#D9D9DC',
  onPrimary: '#FFFFFF',
  tileBlue: '#EFF5FB',
  tileBlueBorder: '#D9E6F4',
  lilac: '#E9EFF8',
  lilacBorder: '#D5DDEF',
  lilacText: '#5A6E93',
  mint: '#E3F2EA',
  mintBorder: '#BFE0CF',
  green: '#3F8F6B',
  greenDark: '#2F7355',
  gold: '#E4B268',
  goldDark: '#8F6526',
  goldBorder: '#EAD3A9',
  cream: '#FCF5E8',
  roseSoft: '#FAEEF2',
  roseBorder: '#EFCBD6',
  rose: '#C4708A',
  red: '#C05F67',
  backdrop: '#17181AA6',
  disabled: '#ABABAF',
};

export type ThemeColors = typeof lightColors;

export const darkColors: ThemeColors = {
  ink: '#FFFFFF',
  inkSoft: '#D5D6D9',
  muted: '#9A9B9F',
  subtle: '#6D6E72',
  page: '#000000',
  card: '#101012',
  cardGlass: '#151517',
  cardGlassBorder: '#343437',
  surface: '#161618',
  surfaceMuted: '#1F1F21',
  line: '#2A2A2C',
  lineSoft: '#1E1E20',
  primary: '#FFFFFF',
  primaryDark: '#F2F2F4',
  primaryPressed: '#E4E4E6',
  primarySoft: '#232325',
  primaryPale: '#151517',
  primaryBorder: '#343437',
  onPrimary: '#0C0C0D',
  tileBlue: '#141C26',
  tileBlueBorder: '#243346',
  lilac: '#191D28',
  lilacBorder: '#2A3346',
  lilacText: '#9FB1D6',
  mint: '#1A2C24',
  mintBorder: '#2E4A3C',
  green: '#63B98F',
  greenDark: '#7FCBA6',
  gold: '#D8A960',
  goldDark: '#E5C07F',
  goldBorder: '#4C3F27',
  cream: '#211C12',
  roseSoft: '#2D2228',
  roseBorder: '#4A323C',
  rose: '#D08BA0',
  red: '#D57C82',
  backdrop: '#000000B3',
  disabled: '#5A5B5E',
};

// ---------------------------------------------------------------------------
// 规范 tokens：字阶 / 圆角 / 间距 / 阴影。新代码一律用 token，别再写散值。
// ---------------------------------------------------------------------------

export const font = {
  caption: 10,
  label: 11,
  meta: 12,
  body: 13,
  subtitle: 15,
  title: 17,
  display: 20,
  hero: 23,
};

export const radius = {
  xs: 8,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
};

export type ThemeShadows = {
  card: {
    shadowColor: string;
    shadowOpacity: number;
    shadowRadius: number;
    shadowOffset: { width: number; height: number };
    elevation: number;
  };
  raised: ThemeShadows['card'];
  overlay: ThemeShadows['card'];
};

const lightShadows: ThemeShadows = {
  card: { shadowColor: '#55565A', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  raised: { shadowColor: '#3F4044', shadowOpacity: 0.1, shadowRadius: 22, shadowOffset: { width: 0, height: 9 }, elevation: 5 },
  overlay: { shadowColor: '#17181A', shadowOpacity: 0.22, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 10 },
};

const darkShadows: ThemeShadows = {
  card: { shadowColor: '#000000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  raised: { shadowColor: '#000000', shadowOpacity: 0.45, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  overlay: { shadowColor: '#000000', shadowOpacity: 0.55, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
};

// ---------------------------------------------------------------------------
// 主题上下文：_layout.tsx 里按系统深浅色选择 lightTheme / darkTheme。
// ---------------------------------------------------------------------------

export type Theme = {
  dark: boolean;
  colors: ThemeColors;
  shadows: ThemeShadows;
};

export const lightTheme: Theme = { dark: false, colors: lightColors, shadows: lightShadows };
export const darkTheme: Theme = { dark: true, colors: darkColors, shadows: darkShadows };

export const ThemeContext = createContext<Theme>(lightTheme);

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

const styleCache = new WeakMap<(theme: Theme) => unknown, Map<string, unknown>>();

/**
 * 按主题缓存的样式工厂：`const styles = useThemedStyles(makeStyles)`。
 * 同一工厂 + 同一主题只计算一次，跨组件共享。
 */
export function useThemedStyles<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => {
    let perScheme = styleCache.get(factory);
    if (!perScheme) {
      perScheme = new Map();
      styleCache.set(factory, perScheme);
    }
    const key = theme.dark ? 'dark' : 'light';
    let styles = perScheme.get(key) as T | undefined;
    if (!styles) {
      styles = factory(theme);
      perScheme.set(key, styles);
    }
    return styles;
  }, [factory, theme]);
}

// ---------------------------------------------------------------------------
// 过渡期兼容导出：尚未迁移到 useThemedStyles 的文件继续引用这些静态值。
// 迁移完成后删除。
// ---------------------------------------------------------------------------

export const colors = lightColors;
export const shadows = lightShadows;
