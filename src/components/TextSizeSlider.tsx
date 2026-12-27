import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { triggerSelectionHaptic } from '@/components/Motion';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

const MIN_PCT = 0;
const MAX_PCT = 25;
const STOPS = [0, 5, 10, 15, 20, 25] as const;

interface TextSizeSliderProps {
  value: number; // 0..25
  onChange: (pct: number) => void;
}

/**
 * Smooth cross-platform (iOS, Android & Web) 0%–25% text size slider.
 * Supports both continuous drag AND direct tap on the track or any 5% stop.
 */
export function TextSizeSlider({ value, onChange }: TextSizeSliderProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const [trackWidth, setTrackWidth] = useState(0);
  const trackRef = useRef<React.ComponentRef<typeof View>>(null);
  const trackMetricsRef = useRef({ left: 0, width: 0 });
  const lastEmittedRef = useRef(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const clamped = Math.max(MIN_PCT, Math.min(MAX_PCT, Math.round(value)));
  const ratio = (clamped - MIN_PCT) / (MAX_PCT - MIN_PCT);

  const commitFromPageX = (pageX: number) => {
    const { left, width } = trackMetricsRef.current;
    if (width <= 0) return;
    const rel = Math.max(0, Math.min(1, (pageX - left) / width));
    const next = Math.round(MIN_PCT + rel * (MAX_PCT - MIN_PCT));
    if (next !== lastEmittedRef.current) {
      lastEmittedRef.current = next;
      if (next % 5 === 0) triggerSelectionHaptic();
      onChangeRef.current(next);
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const pageX = evt.nativeEvent.pageX;
          const node = trackRef.current;
          if (node && typeof node.measureInWindow === 'function') {
            node.measureInWindow((x, _y, w) => {
              if (w > 0) {
                trackMetricsRef.current = { left: x, width: w };
                commitFromPageX(pageX);
              }
            });
          } else {
            commitFromPageX(pageX);
          }
        },
        onPanResponderMove: (evt) => {
          commitFromPageX(evt.nativeEvent.pageX);
        },
      }),
    [],
  );

  const thumbSize = 24;
  const thumbLeft =
    trackWidth > 0 ? Math.max(0, Math.min(trackWidth - thumbSize, ratio * (trackWidth - thumbSize))) : 0;

  return (
    <View style={styles.wrap}>
      <View style={styles.sliderRow}>
        <Text style={[styles.scaleCharSmall, { color: c.inkMuted }]}>A</Text>

        <View
          ref={trackRef}
          style={styles.touchArea}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0) {
              setTrackWidth(w);
              const node = trackRef.current;
              if (node && typeof node.measureInWindow === 'function') {
                node.measureInWindow((x, _y, mw) => {
                  if (mw > 0) trackMetricsRef.current = { left: x, width: mw };
                });
              } else {
                trackMetricsRef.current.width = w;
              }
            }
          }}
          {...panResponder.panHandlers}
        >
          <View style={[styles.trackBg, { backgroundColor: c.ground }]}>
            <View
              style={[
                styles.trackFill,
                {
                  width: `${ratio * 100}%`,
                  backgroundColor: c.headerBg,
                },
              ]}
            />
          </View>

          {/* Crisp Thumb */}
          <View
            pointerEvents="none"
            style={[
              styles.thumb,
              {
                left: thumbLeft,
                backgroundColor: '#FFFFFF',
                borderColor: c.headerBg,
              },
            ]}
          />
        </View>

        <Text style={[styles.scaleCharBig, { color: c.ink }]}>A</Text>
      </View>

      {/* Quick-Tap Percentage Stops */}
      <View style={styles.stopsRow}>
        {STOPS.map((pct) => {
          const active = Math.abs(clamped - pct) <= 2;
          return (
            <Pressable
              key={pct}
              hitSlop={8}
              onPress={() => {
                triggerSelectionHaptic();
                lastEmittedRef.current = pct;
                onChange(pct);
              }}
              style={styles.stopBtn}
            >
              <Text
                style={[
                  styles.stopText,
                  {
                    color: active ? c.headerBg : c.inkMuted,
                    fontFamily: active ? fonts.extrabold : fonts.semibold,
                  },
                ]}
              >
                +{pct}%
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: 4,
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  scaleCharSmall: {
    fontFamily: fonts.extrabold,
    fontSize: 12,
    width: 16,
    textAlign: 'center',
  },
  scaleCharBig: {
    fontFamily: fonts.extrabold,
    fontSize: 19,
    width: 18,
    textAlign: 'center',
  },
  touchArea: {
    flex: 1,
    height: 36,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBg: {
    width: '100%',
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 999,
  },
  thumb: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2.5,
    shadowColor: '#0E241E',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  stopsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
  },
  stopBtn: {
    paddingVertical: 2,
    paddingHorizontal: 3,
  },
  stopText: {
    fontSize: 11,
  },
});
