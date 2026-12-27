import { Feather } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import {
  MOTION,
  PressScale,
  USE_NATIVE_DRIVER,
  useReducedMotion,
} from '@/components/Motion';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

export function ToastBanner() {
  const toast = useHouseStore((s) => s.toast);
  const clearToast = useHouseStore((s) => s.clearToast);
  const { theme, fs } = useTheme();
  const reduced = useReducedMotion();
  const c = theme.colors;

  const [rendered, setRendered] = useState(toast);
  const anim = useRef(new Animated.Value(0)).current;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    activeAnimRef.current?.stop();

    if (toast) {
      setRendered(toast);
      anim.setValue(0);
      const enter = Animated.timing(anim, {
        toValue: 1,
        duration: reduced ? MOTION.duration.reducedFade : 240,
        easing: MOTION.easing.easeOut,
        useNativeDriver: USE_NATIVE_DRIVER,
      });
      activeAnimRef.current = enter;
      enter.start();
    } else if (rendered) {
      const exit = Animated.timing(anim, {
        toValue: 0,
        duration: reduced ? MOTION.duration.reducedFade : 160,
        easing: MOTION.easing.quickExit,
        useNativeDriver: USE_NATIVE_DRIVER,
      });
      activeAnimRef.current = exit;
      exit.start(({ finished }) => {
        if (finished) setRendered(null);
      });
    }
  }, [toast, reduced, anim]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rendered) return null;

  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <Animated.View
        style={{
          opacity: anim,
          transform: reduced
            ? []
            : [
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [18, 0],
                  }),
                },
                {
                  scale: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.95, 1],
                  }),
                },
              ],
        }}
      >
        <PressScale
          scaleTo={0.97}
          onPress={clearToast}
          style={[
            styles.pill,
            {
              backgroundColor: c.ink,
              borderColor: c.headerBg,
            },
          ]}
        >
          <Feather name="check-circle" size={18} color="#86EFAC" />
          <Text style={[styles.text, { fontSize: fs(14) }]}>{rendered.text}</Text>
        </PressScale>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 84,
    alignItems: 'center',
    zIndex: 90,
  },
  pill: {
    maxWidth: 460,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    flexShrink: 1,
  },
});
