import React, { useEffect, useState } from 'react';
import { Animated, Pressable, PressableProps, StyleProp, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme';

// 进场动画窗口：数据从“空 → 有”时打开一个短暂窗口，窗口内挂载的组件
// 播放淡入上移动画；窗口外挂载的组件（虚拟列表滚动出现的新行）直接显示，
// 避免快速滚动时行卡片反复闪烁。
let entranceDeadline = 0;

export function beginEntrance(windowMs = 800) {
  entranceDeadline = Date.now() + windowMs;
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
  const [entrance] = useState(() => {
    const active = Date.now() < entranceDeadline;
    return { active, progress: new Animated.Value(active ? 0 : 1) };
  });
  const { active: animate, progress } = entrance;

  useEffect(() => {
    if (!animate) return;
    const timer = setTimeout(() => {
      Animated.timing(progress, { toValue: 1, duration, useNativeDriver: true }).start();
    }, delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!animate) return <View style={style}>{children}</View>;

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

// 骨架屏：循环呼吸的占位块，用于首次加载（已有结果的手动刷新不替换内容）。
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
  const { colors } = useTheme();
  const [pulse] = useState(() => new Animated.Value(0.55));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 480, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 480, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={[{ width, height, borderRadius, backgroundColor: colors.line }, style, { opacity: pulse }]}
    />
  );
}

// 统一的按压反馈：按下轻微缩小，松开弹性回弹。
// outerStyle 应用到动画外层（需要 flex:1 等布局属性时放这里），其余属性传给 Pressable。
export function PressableScale({
  scaleTo = 0.965,
  outerStyle,
  children,
  ...pressableProps
}: React.PropsWithChildren<PressableProps & { scaleTo?: number; outerStyle?: StyleProp<ViewStyle> }>) {
  const [scale] = useState(() => new Animated.Value(1));
  const pressIn = () => Animated.spring(scale, { toValue: scaleTo, speed: 40, bounciness: 6, useNativeDriver: true }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1, speed: 28, bounciness: 5, useNativeDriver: true }).start();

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
