import React from 'react';
import { Image, ImageProps } from 'expo-image';
import { useTheme } from '../theme';

type CachedImageProps = Omit<ImageProps, 'source' | 'cachePolicy'> & { source: ImageProps['source'] };

// 1×1 的纯色 PNG：加载期间用页面同色系的占位，避免图片位先空一块。
const PLACEHOLDER_LIGHT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4//k9AAWmAtIV1cEtAAAAAElFTkSuQmCC';
const PLACEHOLDER_DARK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQMjAGAAD9AIbzYFhKAAAAAElFTkSuQmCC';

// Use the complete URL as the cache key so normal/shiny images and updated URLs stay distinct.
// transition: 网络图片加载完成后柔和淡入；缓存命中的图片立即显示，不受影响。
export function CachedImage(props: CachedImageProps) {
  const source = props.source;
  const uri = source && typeof source === 'object' && !Array.isArray(source) && 'uri' in source && typeof source.uri === 'string'
    ? source.uri
    : undefined;
  const { dark } = useTheme();
  return <Image
    cachePolicy="memory-disk"
    contentFit="contain"
    transition={160}
    recyclingKey={uri}
    placeholder={dark ? PLACEHOLDER_DARK : PLACEHOLDER_LIGHT}
    placeholderContentFit="fill"
    {...props}
  />;
}
