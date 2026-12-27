import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

// Motion tokens aligned with Material 3 Shared Axis, Emil Kowalski (emil-design-eng),
// mblode ui-animation, and Impeccable animate guidelines:
// - Confident ease-out deceleration for entrances / fills
// - Faster exits than entrances (asymmetric timing)
// - GPU-composited properties only (transform + opacity)
export const MOTION_EASING = {
  // Material 3 Emphasized Decelerate: immediate start, calm settled landing
  emphasizedOut: Easing.bezier(0.05, 0.7, 0.1, 1.0),
  // Emil Kowalski / Impeccable strong ease-out for crisp progress fills
  confidentOut: Easing.bezier(0.16, 1, 0.3, 1),
  // Crisp asymmetric exit curve
  quickExit: Easing.bezier(0.3, 0, 0.8, 0.15),
};

export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export const MOTION_DURATION = {
  pressIn: 80,
  stepExit: 140,
  stepEnter: 290,
  stepEnterDelay: 35,
  barFill: 340,
  barDrain: 230,
  reducedFade: 150,
};

interface SegmentProps {
  index: number;
  isFilled: boolean;
  isActive: boolean;
  delayMs: number;
  activeColor: string;
  trackColor: string;
  pulseActive: boolean;
  reducedMotion: boolean;
  onPress: () => void;
}

function ProgressSegment({
  index,
  isFilled,
  isActive,
  delayMs,
  activeColor,
  trackColor,
  pulseActive,
  reducedMotion,
  onPress,
}: SegmentProps) {
  // Start segment 0 at 0 so the first step visibly fills in left-to-right on open
  const fillAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [segWidth, setSegWidth] = useState(0);
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    animRef.current?.stop();

    if (reducedMotion) {
      animRef.current = Animated.timing(fillAnim, {
        toValue: isFilled ? 1 : 0,
        duration: MOTION_DURATION.reducedFade,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      });
      animRef.current.start();
      return;
    }

    const anim = Animated.timing(fillAnim, {
      toValue: isFilled ? 1 : 0,
      duration: isFilled ? MOTION_DURATION.barFill : MOTION_DURATION.barDrain,
      delay: delayMs,
      easing: isFilled ? MOTION_EASING.confidentOut : Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    animRef.current = anim;
    anim.start();

    return () => {
      anim.stop();
    };
  }, [isFilled, delayMs, reducedMotion, fillAnim]);

  useEffect(() => {
    if (!pulseActive || !isActive || reducedMotion) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.68,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseActive, isActive, reducedMotion, pulseAnim]);

  const effectiveWidth = segWidth > 0 ? segWidth : 120;

  const translateX = reducedMotion
    ? 0
    : fillAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [-effectiveWidth, 0],
      });

  // Solidify smoothly from translucent to solid color as it sweeps in
  const fillOpacity = fillAnim.interpolate({
    inputRange: [0, 0.15, 1],
    outputRange: [0, 0.28, 1],
  });

  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
      accessibilityRole="button"
      accessibilityLabel={`Step ${index + 1}`}
      accessibilityState={{ selected: isActive }}
      style={({ pressed }) => [
        styles.segmentTouch,
        { opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - segWidth) > 1) {
            setSegWidth(w);
          }
        }}
        style={[
          styles.segmentTrack,
          {
            backgroundColor: trackColor,
            height: isActive ? 8 : 6,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.segmentFill,
            {
              backgroundColor: activeColor,
              opacity: Animated.multiply(fillOpacity, pulseAnim),
              transform: [{ translateX }],
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

interface SegmentedStepBarProps {
  totalSteps: number;
  activeIndex: number;
  activeColor: string;
  trackColor: string;
  pulseActive?: boolean;
  reducedMotion?: boolean;
  onSelectStep: (index: number) => void;
}

export function SegmentedStepBar({
  totalSteps,
  activeIndex,
  activeColor,
  trackColor,
  pulseActive = false,
  reducedMotion = false,
  onSelectStep,
}: SegmentedStepBarProps) {
  const prevActiveRef = useRef(-1);
  const prevActive = prevActiveRef.current;

  useEffect(() => {
    prevActiveRef.current = activeIndex;
  }, [activeIndex]);

  return (
    <View style={styles.barRow} accessibilityRole="progressbar">
      {Array.from({ length: totalSteps }).map((_, idx) => {
        const isFilled = idx <= activeIndex;
        const isActive = idx === activeIndex;

        // Subtle sequential cascade only when jumping multiple segments at once
        let delayMs = 0;
        if (!reducedMotion && prevActive >= 0) {
          if (activeIndex > prevActive && idx > prevActive && idx <= activeIndex) {
            delayMs = (idx - prevActive - 1) * 55;
          } else if (activeIndex < prevActive && idx > activeIndex && idx <= prevActive) {
            delayMs = (prevActive - idx) * 40;
          }
        }

        return (
          <ProgressSegment
            key={idx}
            index={idx}
            isFilled={isFilled}
            isActive={isActive}
            delayMs={delayMs}
            activeColor={activeColor}
            trackColor={trackColor}
            pulseActive={pulseActive}
            reducedMotion={reducedMotion}
            onPress={() => onSelectStep(idx)}
          />
        );
      })}
    </View>
  );
}

interface SmoothTimerBarProps {
  progress: number; // 0 to 1
  running: boolean;
  fillColor: string;
  reducedMotion?: boolean;
}

export function SmoothTimerBar({
  progress,
  running,
  fillColor,
  reducedMotion = false,
}: SmoothTimerBarProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const anim = useRef(new Animated.Value(clamped)).current;
  const [trackWidth, setTrackWidth] = useState(0);
  const prevProgressRef = useRef(clamped);

  useEffect(() => {
    const prev = prevProgressRef.current;
    prevProgressRef.current = clamped;

    const isNormalTick = running && clamped < prev && prev - clamped < 0.25;
    Animated.timing(anim, {
      toValue: clamped,
      duration: reducedMotion ? 100 : isNormalTick ? 960 : 260,
      easing: isNormalTick ? Easing.linear : MOTION_EASING.confidentOut,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [clamped, running, reducedMotion, anim]);

  const effectiveWidth = trackWidth > 0 ? trackWidth : 300;
  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-effectiveWidth, 0],
  });

  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - trackWidth) > 1) {
          setTrackWidth(w);
        }
      }}
      style={styles.timerTrack}
    >
      <Animated.View
        style={[
          styles.timerFill,
          {
            backgroundColor: fillColor,
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
}

interface TactilePressableProps {
  children: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  outerStyle?: StyleProp<ViewStyle>;
  haptic?: boolean;
  reducedMotion?: boolean;
  accessibilityLabel?: string;
}

export function TactilePressable({
  children,
  onPress,
  disabled = false,
  style,
  outerStyle,
  haptic = true,
  reducedMotion = false,
  accessibilityLabel,
}: TactilePressableProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (disabled || reducedMotion) return;
    Animated.timing(scale, {
      toValue: 0.965,
      duration: MOTION_DURATION.pressIn,
      easing: Easing.out(Easing.quad),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled || reducedMotion) return;
    Animated.spring(scale, {
      toValue: 1,
      speed: 28,
      bounciness: 3,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const handlePress = () => {
    if (disabled) return;
    if (haptic && Platform.OS !== 'web') {
      try {
        void Haptics.selectionAsync();
      } catch {
        // Ignore unsupported haptic engines
      }
    }
    onPress();
  };

  return (
    <Animated.View style={[outerStyle, { transform: [{ scale }] }]}>
      <Pressable
        disabled={disabled}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityLabel={accessibilityLabel}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 12,
  },
  segmentTouch: {
    flex: 1,
    justifyContent: 'center',
    height: 12,
  },
  segmentTrack: {
    width: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  segmentFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 999,
  },
  timerTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  timerFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 999,
  },
});
