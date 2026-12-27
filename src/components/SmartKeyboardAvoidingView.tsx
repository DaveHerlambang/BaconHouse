import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  KeyboardEvent,
  Platform,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';

/**
 * Tracks whether the virtual keyboard is open on iOS, Android, and iPhone Safari/Web PWA.
 */
export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return;
      const vv = window.visualViewport;
      const check = () => {
        if (!vv) return;
        const shrunk = window.innerHeight - vv.height > 90;
        setVisible(shrunk);
      };
      vv?.addEventListener('resize', check);
      return () => {
        vv?.removeEventListener('resize', check);
      };
    }

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const subShow = Keyboard.addListener(showEvent, () => setVisible(true));
    const subHide = Keyboard.addListener(hideEvent, () => setVisible(false));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  return visible;
}

interface SmartKeyboardAvoidingViewProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  extraOffset?: number;
  onKeyboardOpen?: () => void;
}

/**
 * Precision keyboard avoidance for iPhone (Native Expo Go + iOS App + iPhone Safari PWA) & Android.
 * Instead of fragile hardcoded `keyboardVerticalOffset` magic numbers that fail under custom headers
 * or tab bars, this measures the container's true bottom Y in window coordinates and subtracts the
 * keyboard's exact top Y (`endCoordinates.screenY` on iOS, `visualViewport` on mobile Web).
 */
export function SmartKeyboardAvoidingView({
  children,
  style,
  extraOffset = 0,
  onKeyboardOpen,
}: SmartKeyboardAvoidingViewProps) {
  const outerRef = useRef<React.ComponentRef<typeof View>>(null);
  const bottomPad = useRef(new Animated.Value(0)).current;
  const kbScreenYRef = useRef<number | null>(null);
  const onKeyboardOpenRef = useRef(onKeyboardOpen);
  onKeyboardOpenRef.current = onKeyboardOpen;

  const applyOverlap = useCallback(
    (kbTopY: number | null, durationMs = 220) => {
      if (kbTopY === null) {
        Animated.timing(bottomPad, {
          toValue: 0,
          duration: durationMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start();
        return;
      }

      const node = outerRef.current;
      if (!node || typeof node.measureInWindow !== 'function') return;

      node.measureInWindow((_x, y, _w, h) => {
        if (!h) return;
        const containerBottom = y + h;
        const overlap = Math.max(0, containerBottom - kbTopY + extraOffset);
        Animated.timing(bottomPad, {
          toValue: overlap,
          duration: Math.max(60, durationMs),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start();
      });
    },
    [bottomPad, extraOffset],
  );

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.visualViewport) return;
      const vv = window.visualViewport;
      let wasOpen = false;

      const handleViewport = () => {
        const kbHeight = window.innerHeight - vv.height;
        if (kbHeight <= 80) {
          wasOpen = false;
          bottomPad.setValue(0);
          return;
        }
        const domNode = outerRef.current as unknown as HTMLElement | null;
        if (domNode && typeof domNode.getBoundingClientRect === 'function') {
          const rect = domNode.getBoundingClientRect();
          const visibleBottom = vv.offsetTop + vv.height;
          const overlap = Math.max(0, rect.bottom - visibleBottom + extraOffset);
          bottomPad.setValue(overlap);
        } else {
          bottomPad.setValue(Math.max(0, kbHeight + extraOffset));
        }
        if (!wasOpen) {
          wasOpen = true;
          onKeyboardOpenRef.current?.();
        }
      };

      vv.addEventListener('resize', handleViewport);
      vv.addEventListener('scroll', handleViewport);
      return () => {
        vv.removeEventListener('resize', handleViewport);
        vv.removeEventListener('scroll', handleViewport);
      };
    }

    if (Platform.OS === 'ios') {
      const onFrame = (e: KeyboardEvent) => {
        const screenY = e.endCoordinates?.screenY ?? 0;
        const winH = Dimensions.get('window').height;
        // On iOS, when keyboard dismisses via interactive swipe or hide, screenY returns to window height
        if (screenY >= winH - 20) {
          kbScreenYRef.current = null;
          applyOverlap(null, e.duration || 200);
          return;
        }
        const wasClosed = kbScreenYRef.current === null;
        kbScreenYRef.current = screenY;
        applyOverlap(screenY, e.duration || 220);
        if (wasClosed) {
          onKeyboardOpenRef.current?.();
        }
      };

      const onShow = (e: KeyboardEvent) => {
        const wasClosed = kbScreenYRef.current === null;
        kbScreenYRef.current = e.endCoordinates.screenY;
        applyOverlap(e.endCoordinates.screenY, e.duration || 220);
        if (wasClosed) {
          onKeyboardOpenRef.current?.();
        }
      };

      const onHide = (e: KeyboardEvent) => {
        kbScreenYRef.current = null;
        applyOverlap(null, e.duration || 200);
      };

      const s1 = Keyboard.addListener('keyboardWillShow', onShow);
      const s2 = Keyboard.addListener('keyboardWillChangeFrame', onFrame);
      const s3 = Keyboard.addListener('keyboardWillHide', onHide);
      return () => {
        s1.remove();
        s2.remove();
        s3.remove();
      };
    }

    // Android: native resize handles main window; notify onKeyboardOpen for auto-scroll
    const sShow = Keyboard.addListener('keyboardDidShow', () => {
      onKeyboardOpenRef.current?.();
    });
    return () => {
      sShow.remove();
    };
  }, [applyOverlap, bottomPad, extraOffset]);

  return (
    <View
      ref={outerRef}
      style={[{ flex: 1 }, style]}
      onLayout={() => {
        // Re-measure immediately if container bounds expand (e.g. when bottom tab bar hides on keyboard open!)
        if (Platform.OS === 'ios' && kbScreenYRef.current !== null) {
          applyOverlap(kbScreenYRef.current, 120);
        }
      }}
    >
      <Animated.View style={{ flex: 1, paddingBottom: bottomPad }}>
        {children}
      </Animated.View>
    </View>
  );
}
