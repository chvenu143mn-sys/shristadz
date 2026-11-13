import React from 'react';
import { Image, ImageStyle, StyleProp, View, ViewStyle } from 'react-native';

interface VideoThumbnailProps {
  uri: string | null;
  width: number;
  height: number;
  style?: StyleProp<ViewStyle | ImageStyle>;
}

export default function VideoThumbnail({ uri, width, height, style }: VideoThumbnailProps) {
  if (!uri) {
    return (
      <View
        style={[
          { width, height, backgroundColor: '#1A1A1A' },
          style as StyleProp<ViewStyle>,
        ]}
      />
    );
  }

  return (
    <Image
      source={{ uri }}
      style={[{ width, height }, style as StyleProp<ImageStyle>]}
      resizeMode="cover"
    />
  );
}
