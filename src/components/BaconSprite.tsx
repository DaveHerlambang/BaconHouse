import React from 'react';
import { Image, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import type { BaconFrameKey, BaconSlot, EquippedBacon } from '@/data/baconWardrobe';

// Self-contained frame index map — zero runtime import dependency, 100% HMR crash-proof!
const LOCAL_FRAME_INDEX: Record<BaconFrameKey, number> = {
  idle_0: 0,
  idle_1: 1,
  walk_0: 2,
  walk_1: 3,
  walk_2: 4,
  walk_3: 5,
  happy_0: 6,
  sit_0: 7,
  sit_1: 8,
  sit_2: 9,
  sit_3: 10,
  drag_0: 11,
  snooze_0: 12,
};

const FRAME_COUNT = 13;

const BASE_STRIP = require('../../assets/sprites/bacon/gear/base_bacon.png');

export const BACON_GEAR_STRIPS: Record<string, number> = {
  // 5 Hats
  hat_chef: require('../../assets/sprites/bacon/gear/hat_chef.png'),
  hat_straw: require('../../assets/sprites/bacon/gear/hat_straw.png'),
  hat_crown: require('../../assets/sprites/bacon/gear/hat_crown.png'),
  hat_beret: require('../../assets/sprites/bacon/gear/hat_beret.png'),
  hat_cap: require('../../assets/sprites/bacon/gear/hat_cap.png'),
  // 5 Outfits
  outfit_apron: require('../../assets/sprites/bacon/gear/outfit_apron.png'),
  outfit_bandana: require('../../assets/sprites/bacon/gear/outfit_bandana.png'),
  outfit_hoodie: require('../../assets/sprites/bacon/gear/outfit_hoodie.png'),
  outfit_tux: require('../../assets/sprites/bacon/gear/outfit_tux.png'),
  outfit_sweater: require('../../assets/sprites/bacon/gear/outfit_sweater.png'),
  // 5 Shoes (v2 includes all 4 paws across sitting & walking frames)
  shoes_sneakers: require('../../assets/sprites/bacon/gear/shoes_sneakers_v2.png'),
  shoes_rainboots: require('../../assets/sprites/bacon/gear/shoes_rainboots_v2.png'),
  shoes_socks: require('../../assets/sprites/bacon/gear/shoes_socks_v2.png'),
  shoes_slippers: require('../../assets/sprites/bacon/gear/shoes_slippers_v2.png'),
  shoes_loafers: require('../../assets/sprites/bacon/gear/shoes_loafers_v2.png'),
};

export const BACON_ICON_IMAGES: Record<string, number> = {
  hat_chef: require('../../assets/sprites/bacon/icons/hat_chef.png'),
  hat_straw: require('../../assets/sprites/bacon/icons/hat_straw.png'),
  hat_crown: require('../../assets/sprites/bacon/icons/hat_crown.png'),
  hat_beret: require('../../assets/sprites/bacon/icons/hat_beret.png'),
  hat_cap: require('../../assets/sprites/bacon/icons/hat_cap.png'),
  outfit_apron: require('../../assets/sprites/bacon/icons/outfit_apron.png'),
  outfit_bandana: require('../../assets/sprites/bacon/icons/outfit_bandana.png'),
  outfit_hoodie: require('../../assets/sprites/bacon/icons/outfit_hoodie.png'),
  outfit_tux: require('../../assets/sprites/bacon/icons/outfit_tux.png'),
  outfit_sweater: require('../../assets/sprites/bacon/icons/outfit_sweater.png'),
  shoes_sneakers: require('../../assets/sprites/bacon/icons/shoes_sneakers.png'),
  shoes_rainboots: require('../../assets/sprites/bacon/icons/shoes_rainboots.png'),
  shoes_socks: require('../../assets/sprites/bacon/icons/shoes_socks.png'),
  shoes_slippers: require('../../assets/sprites/bacon/icons/shoes_slippers.png'),
  shoes_loafers: require('../../assets/sprites/bacon/icons/shoes_loafers.png'),
};

const WEB_PIXEL_STYLE =
  Platform.OS === 'web'
    ? ({
        imageRendering: 'pixelated',
        pointerEvents: 'none',
        userSelect: 'none',
        WebkitUserDrag: 'none',
      } as object)
    : undefined;

export function AccessoryIconPreview({
  itemId,
  size = 58,
}: {
  itemId: string;
  slot?: BaconSlot;
  size?: number;
}) {
  const src = BACON_ICON_IMAGES[itemId];
  if (!src) return null;

  return (
    <Image
      source={src}
      fadeDuration={0}
      resizeMode="contain"
      style={[{ width: size, height: size }, WEB_PIXEL_STYLE]}
    />
  );
}

interface BaconSpriteProps {
  frame: BaconFrameKey;
  equipped?: EquippedBacon;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function BaconSprite({
  frame,
  equipped,
  size = 64,
  style,
}: BaconSpriteProps) {
  const colIndex = LOCAL_FRAME_INDEX[frame] ?? 0;
  const stripStyle = [
    styles.stripImg,
    {
      width: size * FRAME_COUNT,
      height: size,
      left: -colIndex * size,
    },
    WEB_PIXEL_STYLE,
  ];

  const outfitSrc = equipped?.outfit ? BACON_GEAR_STRIPS[equipped.outfit] : undefined;
  const shoesSrc = equipped?.shoes ? BACON_GEAR_STRIPS[equipped.shoes] : undefined;
  const hatSrc = equipped?.hat ? BACON_GEAR_STRIPS[equipped.hat] : undefined;

  return (
    <View style={[styles.viewport, { width: size, height: size }, style]}>
      <Image
        source={BASE_STRIP}
        fadeDuration={0}
        resizeMode="stretch"
        style={stripStyle}
      />
      {outfitSrc ? (
        <Image
          source={outfitSrc}
          fadeDuration={0}
          resizeMode="stretch"
          style={stripStyle}
        />
      ) : null}
      {shoesSrc ? (
        <Image
          source={shoesSrc}
          fadeDuration={0}
          resizeMode="stretch"
          style={stripStyle}
        />
      ) : null}
      {hatSrc ? (
        <Image
          source={hatSrc}
          fadeDuration={0}
          resizeMode="stretch"
          style={stripStyle}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    position: 'relative',
    overflow: 'hidden',
  },
  stripImg: {
    position: 'absolute',
    top: 0,
  },
});
