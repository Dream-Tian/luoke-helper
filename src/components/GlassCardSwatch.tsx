import React, { useMemo } from 'react';
import { Image } from 'expo-image';
import { CachedImage } from './CachedImage';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { glassCatalog } from '../glass';
import type { GlassCardSelection } from '../glass-store';
import { glassCardSource } from '../data/glass-card-images';

// 色卡图形：
// - 常规配色（39×4）+ 隐藏/赛季炫彩 S1~S5 与黑白：使用打包进本地的真图（assets/glass-cards）。
// - 只有目录里还没有的新款（未知隐藏编号）才退回 SVG 占位绘制。

function starPath(cx: number, cy: number, r: number, points: number, innerRatio: number): string {
  const inner = r * innerRatio;
  const segments: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? r : inner;
    const angle = (Math.PI / points) * i - Math.PI / 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    segments.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return `${segments.join(' ')} Z`;
}

function hollowStar(cx: number, cy: number, r: number): string {
  return starPath(cx, cy, r, 5, 0.5);
}

const SPOTS: [number, number, number][] = [
  [38, 22, 9], [18, 12, 5], [58, 12, 5.5], [62, 32, 6], [26, 32, 4.5], [48, 34, 4],
];

function HiddenSwatch({ hiddenId, style }: { hiddenId: number; style?: object }) {
  // 同屏会出现多个实例，渐变 id 必须逐实例唯一，否则 SVG defs 互相串色。
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const hidden = glassCatalog.hidden.find((entry) => entry.id === hiddenId);
  const accent = hidden?.nameColor ?? '#8a8f9c';
  return (
    <Svg viewBox="0 0 76 46" style={style}>
      <Defs>
        <LinearGradient id={`glass-hidden-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#20242f" />
          <Stop offset="1" stopColor="#33394a" />
        </LinearGradient>
      </Defs>
      <Path d="M0,0 L76,0 L76,46 L0,46 Z" fill={`url(#glass-hidden-${uid})`} />
      {SPOTS.map((spot, index) => {
        const [x, y, r] = SPOTS[(hiddenId + index) % SPOTS.length];
        if ((hiddenId + index) % 5 === 4) return null;
        return <Path key={index} d={hollowStar(x, y, r)} fill="none" stroke={accent} strokeWidth={1.4} opacity={0.95} />;
      })}
    </Svg>
  );
}

export function GlassCardSwatch({ card, style, onLoad, onError }: {
  card: GlassCardSelection;
  style?: object;
  onLoad?: () => void;
  onError?: () => void;
}) {
  const source = useMemo(() => glassCardSource(card), [card]);
  // 特殊卡用包内原图，避免覆盖安装后复用旧版资源编号对应的磁盘缓存。
  if (source && card.kind === 'hidden') {
    return <Image key={card.hiddenId} source={source} cachePolicy="memory" contentFit="contain" style={style} onLoad={onLoad} onError={onError} />;
  }
  if (source) return <CachedImage source={source} style={style} onLoad={onLoad} onError={onError} />;
  return <HiddenSwatch hiddenId={card.kind === 'hidden' ? card.hiddenId : 1000} style={style} />;
}
