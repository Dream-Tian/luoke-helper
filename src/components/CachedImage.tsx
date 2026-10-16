import React from 'react';
import { Image, ImageProps } from 'expo-image';

type CachedImageProps = Omit<ImageProps, 'source' | 'cachePolicy'> & { source: ImageProps['source'] };

// Use the complete URL as the cache key so normal/shiny images and updated URLs stay distinct.
// transition: 网络图片加载完成后柔和淡入；缓存命中的图片立即显示，不受影响。
export function CachedImage(props: CachedImageProps) {
  const source = props.source;
  const uri = source && typeof source === 'object' && !Array.isArray(source) && 'uri' in source && typeof source.uri === 'string'
    ? source.uri
    : undefined;
  return <Image cachePolicy="memory-disk" contentFit="contain" transition={160} recyclingKey={uri} {...props} />;
}
