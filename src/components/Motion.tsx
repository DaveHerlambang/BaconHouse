import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  ImageProps,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

// Unified BaconHouse Motion Tokens
// Grounded in Emil Kowalski (emil-design-eng / animate-expo),
// Impeccable (animate.md), mblode (ui-animation), and Material Design 3.
export const MOTION = {
  easing: {
    // Emil Kowalski signature crisp ease-out (fast response, calm settle)
    easeOut: Easing.bezier(0.23, 1, 0.32, 1),
    // Material 3 Emphasized Decelerate for spatial arrivals & dialogs
    emphasizedOut: Easing.bezier(0.05, 0.7, 0.1, 1.0),
    // Impeccable confident arrival for fills & reveals
    confidentOut: Easing.bezier(0.16, 1, 0.3, 1),
    // Emil Kowalski on-screen gliding pill / morphing curve
    inOut: Easing.bezier(0.77, 0, 0.175, 1),
    // Asymmetric faster exit curve
    quickExit: Easing.bezier(0.3, 0, 0.8, 0.15),
  },
  duration: {
    pressIn: 75,
    fast: 150,
    normal: 240,
    dialog: 260,
    reducedFade: 130,
  },
};

let cachedReducedMotion = false;

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(cachedReducedMotion);

  useEffect(() => {
    let mounted = true;

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      cachedReducedMotion = mq.matches;
      setReduced(mq.matches);
      const onChange = (e: MediaQueryListEvent) => {
        cachedReducedMotion = e.matches;
        if (mounted) setReduced(e.matches);
      };
      mq.addEventListener?.('change', onChange);
      return () => {
        mounted = false;
        mq.removeEventListener?.('change', onChange);
      };
    }

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        cachedReducedMotion = enabled;
        if (mounted) setReduced(enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      cachedReducedMotion = enabled;
      setReduced(enabled);
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return reduced;
}

export function triggerSelectionHaptic() {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.selectionAsync();
  } catch {
    // Ignore on devices without haptic engine
  }
}

interface PressScaleProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  haptic?: boolean;
  hoverLift?: boolean;
  hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
  style?: StyleProp<ViewStyle>;
  outerStyle?: StyleProp<ViewStyle>;
  accessibilityRole?: 'button' | 'tab' | 'link';
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean };
}

export function PressScale({
  children,
  onPress,
  disabled = false,
  scaleTo = 0.97,
  haptic = false,
  hoverLift = false,
  hitSlop,
  style,
  outerStyle,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
}: PressScaleProps) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const hoverY = useRef(new Animated.Value(0)).current;

  const onPressIn = () => {
    if (disabled || reduced) return;
    Animated.timing(scale, {
      toValue: scaleTo,
      duration: MOTION.duration.pressIn,
      easing: Easing.out(Easing.quad),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const onPressOut = () => {
    if (disabled || reduced) return;
    Animated.spring(scale, {
      toValue: 1,
      speed: 30,
      bounciness: 2,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const onHoverIn = () => {
    if (Platform.OS !== 'web' || disabled || reduced) return;
    Animated.timing(hoverY, {
      toValue: hoverLift ? -2 : -0.5,
      duration: 140,
      easing: MOTION.easing.easeOut,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const onHoverOut = () => {
    if (Platform.OS !== 'web' || disabled || reduced) return;
    Animated.timing(hoverY, {
      toValue: 0,
      duration: 140,
      easing: MOTION.easing.easeOut,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const handlePress = () => {
    if (disabled) return;
    if (haptic) triggerSelectionHaptic();
    onPress?.();
  };

  // Outer wrapper stays static for stable hover hit-testing (Impeccable animate.md);
  // inner Animated.View carries subtle scale + hover lift without shifting layout bounds.
  return (
    <Pressable
      disabled={disabled}
      onPress={handlePress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onHoverIn={onHoverIn}
      onHoverOut={onHoverOut}
      hitSlop={hitSlop}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      style={outerStyle}
    >
      <Animated.View
        style={[
          style,
          { transform: [{ translateY: hoverY }, { scale }] },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

interface FadeSlideInProps {
  children: React.ReactNode;
  delay?: number;
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}

export function FadeSlideIn({
  children,
  delay = 0,
  distance = 10,
  duration = MOTION.duration.normal,
  style,
}: FadeSlideInProps) {
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Cap stagger delay so users never wait on long lists (Impeccable rule)
    const boundedDelay = reduced ? 0 : Math.min(delay, 180);
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? MOTION.duration.reducedFade : duration,
      delay: boundedDelay,
      easing: MOTION.easing.emphasizedOut,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [anim, delay, duration, reduced]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: reduced
            ? []
            : [
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [distance, 0],
                  }),
                },
              ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

interface DialogCardMotionProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

// Emil Kowalski rule: never scale from 0; always emerge from 0.94 + opacity
export function DialogCardMotion({ children, style }: DialogCardMotionProps) {
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? MOTION.duration.reducedFade : MOTION.duration.dialog,
      easing: MOTION.easing.emphasizedOut,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [anim, reduced]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: reduced
            ? []
            : [
                {
                  scale: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.94, 1],
                  }),
                },
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [10, 0],
                  }),
                },
              ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

interface AnimatedShakeProps {
  children: React.ReactNode;
  triggerKey: string;
  style?: StyleProp<ViewStyle>;
}

export function AnimatedShake({ children, triggerKey, style }: AnimatedShakeProps) {
  const reduced = useReducedMotion();
  const x = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!triggerKey) return;
    opacity.setValue(0);
    x.setValue(0);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        easing: MOTION.easing.easeOut,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      ...(reduced
        ? []
        : [
            Animated.sequence([
              Animated.timing(x, { toValue: -6, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
              Animated.timing(x, { toValue: 6, duration: 54, useNativeDriver: USE_NATIVE_DRIVER }),
              Animated.timing(x, { toValue: -4, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
              Animated.timing(x, { toValue: 3, duration: 44, useNativeDriver: USE_NATIVE_DRIVER }),
              Animated.timing(x, { toValue: 0, duration: 42, useNativeDriver: USE_NATIVE_DRIVER }),
            ]),
          ]),
    ]).start();
  }, [triggerKey, reduced, x, opacity]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateX: x }] }]}>
      {children}
    </Animated.View>
  );
}

interface AnimatedNumberPopProps {
  value: string | number;
  style?: StyleProp<TextStyle>;
}

export function AnimatedNumberPop({ value, style }: AnimatedNumberPopProps) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const prevRef = useRef(value);

  useEffect(() => {
    if (prevRef.current === value) return;
    prevRef.current = value;
    if (reduced) return;

    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.14,
        duration: 90,
        easing: MOTION.easing.easeOut,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(scale, {
        toValue: 1,
        speed: 26,
        bounciness: 4,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [value, reduced, scale]);

  return (
    <Animated.Text style={[style, { transform: [{ scale }] }]}>
      {value}
    </Animated.Text>
  );
}

interface FadeInImageProps extends ImageProps {
  fadeDurationMs?: number;
}

export function FadeInImage({
  style,
  fadeDurationMs = 220,
  onLoad,
  ...rest
}: FadeInImageProps) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0)).current;

  return (
    <Animated.Image
      {...rest}
      onLoad={(e) => {
        Animated.timing(opacity, {
          toValue: 1,
          duration: reduced ? 80 : fadeDurationMs,
          easing: MOTION.easing.easeOut,
          useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
        onLoad?.(e);
      }}
      style={[style, { opacity }]}
    />
  );
}

export interface SegmentedOption<T extends string> {
  key: T;
  label: string;
}

interface SlidingSegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  trackColor: string;
  pillColor: string;
  activeTextColor: string;
  inactiveTextColor: string;
  fontSize?: number;
  pillShadow?: boolean;
  style?: StyleProp<ViewStyle>;
  itemPaddingHorizontal?: number;
  itemPaddingVertical?: number;
  borderRadius?: number;
}

// Interruptible gliding pill segmented control (inspired by Framer Motion layoutId / Emil Kowalski)
export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  trackColor,
  pillColor,
  activeTextColor,
  inactiveTextColor,
  fontSize = 13,
  pillShadow = true,
  style,
  itemPaddingHorizontal = 12,
  itemPaddingVertical = 7,
  borderRadius = 999,
}: SlidingSegmentedControlProps<T>) {
  const reduced = useReducedMotion();
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const [innerWidth, setInnerWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const initializedRef = useRef(false);

  const count = Math.max(1, options.length);
  const segWidth = innerWidth > 0 ? innerWidth / count : 0;

  useEffect(() => {
    if (segWidth <= 0) return;
    const target = activeIdx * segWidth;
    if (!initializedRef.current || reduced) {
      initializedRef.current = true;
      translateX.setValue(target);
      return;
    }
    Animated.spring(translateX, {
      toValue: target,
      speed: 24,
      bounciness: 2,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [activeIdx, segWidth, reduced, translateX]);

  return (
    <View
      style={[
        styles.segTrack,
        { backgroundColor: trackColor, borderRadius },
        style,
      ]}
    >
      <View
        style={styles.segInner}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - innerWidth) > 0.5) {
            setInnerWidth(w);
          }
        }}
      >
        {segWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segPill,
              pillShadow ? styles.segPillShadow : undefined,
              {
                width: segWidth,
                backgroundColor: pillColor,
                borderRadius: Math.max(8, borderRadius - 3),
                transform: [{ translateX }],
              },
            ]}
          />
        ) : null}

        {options.map((opt) => {
          const active = opt.key === value;
          return (
            <Pressable
              key={opt.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (!active) {
                  triggerSelectionHaptic();
                  onChange(opt.key);
                }
              }}
              style={[
                styles.segItem,
                {
                  paddingHorizontal: itemPaddingHorizontal,
                  paddingVertical: itemPaddingVertical,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.segLabel,
                  {
                    color: active ? activeTextColor : inactiveTextColor,
                    fontSize,
                  },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface PulseDotProps {
  color: string;
  size?: number;
  active?: boolean;
}

export function PulseDot({ color, size = 8, active = true }: PulseDotProps) {
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active || reduced) {
      anim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, {
          toValue: 0.35,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(anim, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, reduced, anim]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: anim,
      }}
    />
  );
}

interface SkeletonCardProps {
  surfaceColor: string;
  shimmerColor: string;
  height?: number;
  borderRadius?: number;
  lines?: number;
  withMedia?: boolean;
}

/** Smooth reduced-motion-safe skeleton placeholder replacing plain initial spinners. */
export function SkeletonCard({
  surfaceColor,
  shimmerColor,
  height,
  borderRadius = 20,
  lines = 2,
  withMedia = false,
}: SkeletonCardProps) {
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    if (reduced) {
      pulse.setValue(0.75);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  return (
    <View
      style={[
        styles.skelCard,
        { backgroundColor: surfaceColor, borderRadius, minHeight: height },
      ]}
    >
      {withMedia ? (
        <Animated.View
          style={[
            styles.skelThumb,
            { backgroundColor: shimmerColor, opacity: pulse },
          ]}
        />
      ) : null}
      <View style={styles.skelLines}>
        <Animated.View
          style={[
            styles.skelBarTitle,
            { backgroundColor: shimmerColor, opacity: pulse },
          ]}
        />
        {lines >= 2 ? (
          <Animated.View
            style={[
              styles.skelBarSub,
              { backgroundColor: shimmerColor, opacity: pulse },
            ]}
          />
        ) : null}
        {lines >= 3 ? (
          <Animated.View
            style={[
              styles.skelBarShort,
              { backgroundColor: shimmerColor, opacity: pulse },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  skelCard: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  skelThumb: {
    width: 64,
    height: 64,
    borderRadius: 14,
  },
  skelLines: {
    flex: 1,
    gap: 8,
  },
  skelBarTitle: {
    height: 15,
    width: '68%',
    borderRadius: 8,
  },
  skelBarSub: {
    height: 12,
    width: '48%',
    borderRadius: 6,
  },
  skelBarShort: {
    height: 12,
    width: '32%',
    borderRadius: 6,
  },
  segTrack: {
    padding: 3,
  },
  segInner: {
    flexDirection: 'row',
    position: 'relative',
    alignItems: 'center',
  },
  segPill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  segPillShadow: {
    shadowColor: '#0E241E',
    shadowOpacity: 0.1,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  segItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segLabel: {
    fontWeight: '800',
  },
});
