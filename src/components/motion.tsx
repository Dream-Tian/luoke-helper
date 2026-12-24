import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, PressableProps, StyleProp, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme';

// 进场动画窗口：数据从“空 → 有”时打开一个短暂窗口，窗口内挂载的组件
// 播放淡入上移动画；窗口外挂载的组件（虚拟列表滚动出现的新行）直接显示，
// 避免快速滚动时行卡片反复闪烁。
let entranceDeadline = 0;

export function beginEntrance(windowMs = 800) {
  entranceDeadline = Date.now() + windowMs;
}

/** 系统「移除动画」开关。开启后所有位移 / 循环动画都只呈现终态。 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (alive) setReduced(value); })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { alive = false; subscription.remove(); };
  }, []);
  return reduced;
}

export function EntranceView({
  delay = 0,
  dy = 10,
  duration = 240,
  children,
  style,
}: {
  delay?: number;
  dy?: number;
  duration?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [entrance] = useState(() => {
    const active = Date.now() < entranceDeadline;
    return { active, progress: new Animated.Value(active ? 0 : 1) };
  });
  const { active: animate, progress } = entrance;
  const shouldAnimate = animate && !reduced;

  useEffect(() => {
    if (!shouldAnimate) {
      progress.setValue(1);
      return;
    }
    const timer = setTimeout(() => {
      Animated.timing(progress, { toValue: 1, duration, useNativeDriver: true }).start();
    }, delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAnimate]);

  if (!shouldAnimate) return <View style={style}>{children}</View>;

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

/**
 * 骨架屏扫光：所有 Skeleton 共用同一条 Animated.Value，只有一条原生驱动的循环，
 * 不再为每个占位块各起一段 opacity 呼吸动画。
 */
let shimmer: Animated.Value | null = null;
let shimmerLoop: ReturnType<typeof Animated.loop> | null = null;
let shimmerUsers = 0;

function ensureShimmer(): Animated.Value {
  if (!shimmer) shimmer = new Animated.Value(0);
  return shimmer;
}

function acquireShimmer() {
  shimmerUsers += 1;
  if (shimmerUsers > 1) return;
  const value = ensureShimmer();
  value.setValue(0);
  shimmerLoop = Animated.loop(Animated.timing(value, { toValue: 1, duration: 1150, useNativeDriver: true }));
  shimmerLoop.start();
}

function releaseShimmer() {
  shimmerUsers = Math.max(0, shimmerUsers - 1);
  if (shimmerUsers > 0) return;
  shimmerLoop?.stop();
  shimmerLoop = null;
  shimmer?.setValue(0);
}

export function Skeleton({
  width,
  height,
  borderRadius = 8,
  style,
}: {
  width?: number | `${number}%` | '100%';
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, dark } = useTheme();
  const reduced = useReducedMotion();
  const numericWidth = typeof width === 'number' ? width : undefined;
  const [measuredWidth, setMeasuredWidth] = useState(numericWidth ?? 100);
  const [shimmerValue] = useState(() => ensureShimmer());
  const boxWidth = numericWidth ?? measuredWidth;
  const band = Math.max(30, Math.min(140, boxWidth * 0.5));
  const translateX = shimmerValue.interpolate({ inputRange: [0, 1], outputRange: [-band, boxWidth] });

  useEffect(() => {
    if (reduced) return;
    acquireShimmer();
    return releaseShimmer;
  }, [reduced]);

  return (
    <View
      onLayout={(event) => {
        if (numericWidth === undefined) setMeasuredWidth(event.nativeEvent.layout.width);
      }}
      style={[{ width, height, borderRadius, backgroundColor: colors.line, overflow: 'hidden' }, style]}>
      {reduced ? null : (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: band,
            backgroundColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.55)',
            transform: [{ translateX }],
          }}
        />
      )}
    </View>
  );
}

/** 内容从骨架切换到真实内容时的轻柔淡入（不位移，避免布局跳动）。 */
export function FadeInView({
  children,
  style,
  duration = 180,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  duration?: number;
}) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: true }).start();
  }, [duration, opacity, reduced]);

  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

// 统一的按压反馈：按下轻微缩小，松开弹性回弹。
// outerStyle 应用到动画外层（需要 flex:1 等布局属性时放这里），其余属性传给 Pressable。
export function PressableScale({
  scaleTo = 0.965,
  outerStyle,
  children,
  ...pressableProps
}: React.PropsWithChildren<PressableProps & { scaleTo?: number; outerStyle?: StyleProp<ViewStyle> }>) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const pressIn = () => {
    if (reduced) return;
    Animated.spring(scale, { toValue: scaleTo, speed: 40, bounciness: 6, useNativeDriver: true }).start();
  };
  const pressOut = () => {
    if (reduced) return;
    Animated.spring(scale, { toValue: 1, speed: 28, bounciness: 5, useNativeDriver: true }).start();
  };

  return (
    <Animated.View style={[outerStyle, { transform: [{ scale }] }]}>
      <Pressable
        {...pressableProps}
        onPressIn={(event) => { pressIn(); pressableProps.onPressIn?.(event); }}
        onPressOut={(event) => { pressOut(); pressableProps.onPressOut?.(event); }}>
        {children}
      </Pressable>
    </Animated.View>
  );
}
