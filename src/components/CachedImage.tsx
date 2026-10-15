import React from 'react';
import { Image, ImageProps } from 'expo-image';

type CachedImageProps = Omit<ImageProps, 'source' | 'cachePolicy'> & { source: { uri?: string } };

// Use the complete URL as the cache key so normal/shiny images and updated URLs stay distinct.
// transition: 网络图片加载完成后柔和淡入；缓存命中的图片立即显示，不受影响。
export function CachedImage(props: CachedImageProps) {
  return <Image cachePolicy="memory-disk" contentFit="contain" transition={160} recyclingKey={props.source.uri} {...props} />;
}
