import React from 'react';
import { Image, Platform, StyleProp, ImageStyle } from 'react-native';

const pixelCoin = require('../../assets/sprites/bacon/icons/pixel_coin.png');

interface PixelCoinIconProps {
  size?: number;
  style?: StyleProp<ImageStyle>;
}

export function PixelCoinIcon({ size = 20, style }: PixelCoinIconProps) {
  return (
    <Image
      source={pixelCoin}
      fadeDuration={0}
      resizeMode="contain"
      style={[
        { width: size, height: size },
        Platform.OS === 'web'
          ? ({
              imageRendering: 'pixelated',
              pointerEvents: 'none',
              userSelect: 'none',
            } as object)
          : undefined,
        style,
      ]}
    />
  );
}
