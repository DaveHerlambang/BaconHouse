import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

const brandCrest = require('../../assets/images/brand-mark.png');

interface BrandMarkProps {
  size?: number;
  framed?: boolean;
}

export function BrandMark({ size = 42, framed = false }: BrandMarkProps) {
  if (framed) {
    const innerSize = Math.round(size * 0.78);
    return (
      <View
        style={[
          styles.framedTile,
          {
            width: size,
            height: size,
            borderRadius: Math.round(size * 0.28),
          },
        ]}
      >
        <Image
          source={brandCrest}
          style={{ width: innerSize, height: innerSize }}
          resizeMode="contain"
        />
      </View>
    );
  }

  return (
    <View style={[styles.bareWrap, { width: size, height: size }]}>
      <Image
        source={brandCrest}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
    </View>
  );
}

interface BrandWordmarkProps {
  fontSize: number;
}

export function BrandWordmark({ fontSize }: BrandWordmarkProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <Text
      style={[
        styles.wordmark,
        {
          fontSize,
          lineHeight: Math.round(fontSize * 1.16),
        },
      ]}
    >
      <Text style={{ color: c.ink }}>Bacon</Text>
      <Text style={{ color: c.wordmarkAccent }}>House</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  bareWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  framedTile: {
    backgroundColor: '#FFF8EC',
    borderWidth: 1,
    borderColor: 'rgba(20, 69, 61, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  wordmark: {
    fontFamily: fonts.extrabold,
    letterSpacing: -0.6,
  },
});
