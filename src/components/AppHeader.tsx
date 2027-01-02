import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark, BrandWordmark } from '@/components/BrandMark';
import {
  AnimatedNumberPop,
  MOTION,
  PressScale,
  triggerSelectionHaptic,
  USE_NATIVE_DRIVER,
  useReducedMotion,
} from '@/components/Motion';
import { PixelCoinIcon } from '@/components/PixelCoinIcon';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

export function AppHeader() {
  const insets = useSafeAreaInsets();
  const { theme, fs } = useTheme();
  const { t } = useT();
  const reduced = useReducedMotion();
  const members = useHouseStore((s) => s.members);
  const activeMemberId = useHouseStore((s) => s.activeMemberId);
  const authEmail = useHouseStore((s) => s.authEmail);
  const activeMember = members.find((m) => m.id === activeMemberId) ?? members[0];
  const displayName = activeMember?.name ?? (authEmail.split('@')[0] || 'Keluarga');
  const displayPoints = activeMember?.points ?? 0;
  const c = theme.colors;

  const gearAnim = useRef(new Animated.Value(0)).current;
  const gearScale = useRef(new Animated.Value(1)).current;

  const onGearPressIn = () => {
    if (reduced) return;
    Animated.parallel([
      Animated.timing(gearAnim, {
        toValue: 1,
        duration: 130,
        easing: MOTION.easing.easeOut,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(gearScale, {
        toValue: 0.93,
        duration: MOTION.duration.pressIn,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  };

  const onGearPressOut = () => {
    if (reduced) return;
    Animated.parallel([
      Animated.spring(gearAnim, {
        toValue: 0,
        speed: 22,
        bounciness: 3,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(gearScale, {
        toValue: 1,
        speed: 28,
        bounciness: 2,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: c.ground,
          paddingTop: Math.max(insets.top, 10) + 4,
        },
      ]}
    >
      <View style={styles.inner}>
        <View style={styles.brandRow}>
          <BrandMark size={42} />
          <View style={styles.brandTextCol}>
            <BrandWordmark fontSize={fs(19)} />
            <View style={styles.memberRow}>
              <View style={[styles.memberDot, { backgroundColor: c.ready }]} />
              <Text style={[styles.brandSub, { color: c.inkMuted, fontSize: fs(12) }]} numberOfLines={1}>
                {displayName}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.actions}>
          <PressScale
            scaleTo={0.95}
            accessibilityRole="button"
            accessibilityLabel={t.header.pointsA11y}
            onPress={() => router.push('/rewards')}
            style={[styles.pointsBtn, { backgroundColor: c.surface }]}
          >
            <View style={[styles.starMini, { backgroundColor: c.pointsSoft }]}>
              <PixelCoinIcon size={18} />
            </View>
            <AnimatedNumberPop
              value={displayPoints}
              style={[styles.pointsText, { color: c.ink, fontSize: fs(14) }]}
            />
          </PressScale>

          <Animated.View style={{ transform: [{ scale: gearScale }] }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.header.settingsA11y}
              onPressIn={onGearPressIn}
              onPressOut={onGearPressOut}
              onPress={() => {
                triggerSelectionHaptic();
                router.push('/settings');
              }}
              style={[styles.settingsBtn, { backgroundColor: c.surface }]}
            >
              <Animated.View
                style={{
                  transform: [
                    {
                      rotate: gearAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', '40deg'],
                      }),
                    },
                  ],
                }}
              >
                <Feather name="settings" size={19} color={c.ink} />
              </Animated.View>
            </Pressable>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingBottom: 8,
    paddingHorizontal: 16,
  },
  inner: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandTextCol: {
    justifyContent: 'center',
    gap: 1,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  memberDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  brandSub: {
    fontFamily: fonts.regular,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pointsBtn: {
    minHeight: 44,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  starMini: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointsText: {
    fontFamily: fonts.extrabold,
    fontVariant: ['tabular-nums'],
  },
  pointsUnit: {
    fontFamily: fonts.bold,
  },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
});
