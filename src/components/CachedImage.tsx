import React from 'react';
import { Image, ImageProps } from 'expo-image';

type CachedImageProps = Omit<ImageProps, 'source' | 'cachePolicy'> & { source: { uri?: string } };

// Use the complete URL as the cache key so normal/shiny images and updated URLs stay distinct.
export function CachedImage(props: CachedImageProps) {
  return <Image cachePolicy="memory-disk" contentFit="contain" transition={0} recyclingKey={props.source.uri} {...props} />;
}
