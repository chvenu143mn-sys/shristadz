import React from 'react';
import { Image, ImageStyle, StyleProp, Text, View, ViewStyle } from 'react-native';

interface AvatarProps {
  uri: string | null;
  size: number;
  style?: StyleProp<ViewStyle | ImageStyle>;
}

export default function Avatar({ uri, size, style }: AvatarProps) {
  const borderRadius = size / 2;

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={[
          { width: size, height: size, borderRadius },
          style as StyleProp<ImageStyle>,
        ]}
        resizeMode="cover"
      />
    );
  }

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: '#111318',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style as StyleProp<ViewStyle>,
      ]}
    >
      <Text style={{ fontSize: size * 0.45, color: 'rgba(255,255,255,0.60)' }}>
        ◉
      </Text>
    </View>
  );
}
