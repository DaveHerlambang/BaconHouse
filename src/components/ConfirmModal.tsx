import { Feather } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  MOTION,
  PressScale,
  USE_NATIVE_DRIVER,
  useReducedMotion,
} from '@/components/Motion';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import { radius, space } from '@/theme/tokens';

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  icon?: keyof typeof Feather.glyphMap;
}

export function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  icon = 'trash-2',
}: ConfirmModalProps) {
  const { theme, fs, lh } = useTheme();
  const reduced = useReducedMotion();
  const c = theme.colors;

  // Keep modal mounted briefly while playing asymmetric quickExit animation (Impeccable animate.md)
  const [mounted, setMounted] = useState(visible);
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const exitingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      exitingRef.current = false;
      setMounted(true);
      anim.setValue(0);
      Animated.timing(anim, {
        toValue: 1,
        duration: reduced ? MOTION.duration.reducedFade : MOTION.duration.dialog,
        easing: MOTION.easing.emphasizedOut,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    } else if (mounted) {
      exitingRef.current = true;
      Animated.timing(anim, {
        toValue: 0,
        duration: reduced ? 100 : 150,
        easing: MOTION.easing.quickExit,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start(({ finished }) => {
        if (finished) {
          exitingRef.current = false;
          setMounted(false);
        }
      });
    }
  }, [visible, mounted, reduced, anim]);

  if (!mounted) return null;

  const safeCancel = () => {
    if (exitingRef.current) return;
    onCancel();
  };

  const safeConfirm = () => {
    if (exitingRef.current) return;
    onConfirm();
  };

  return (
    <Modal
      visible={mounted}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={safeCancel}
    >
      <Animated.View style={[styles.overlay, { opacity: anim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={safeCancel} />
        <Animated.View
          style={[
            styles.cardWrap,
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
          <View
            style={[
              styles.card,
              {
                backgroundColor: c.surface,
                borderColor: c.border,
              },
            ]}
          >
            <View style={[styles.iconOrb, { backgroundColor: c.dangerSoft }]}>
              <Feather name={icon} size={22} color={c.danger} />
            </View>
            <Text style={[styles.title, { color: c.ink, fontSize: fs(17), lineHeight: lh(23) }]}>
              {title}
            </Text>
            <Text
              style={[styles.message, { color: c.inkMuted, fontSize: fs(14), lineHeight: lh(21) }]}
            >
              {message}
            </Text>

            <View style={styles.btnRow}>
              <PressScale
                scaleTo={0.96}
                outerStyle={{ flex: 1 }}
                onPress={safeCancel}
                style={[styles.cancelBtn, { backgroundColor: c.ground }]}
              >
                <Text style={[styles.cancelText, { color: c.ink, fontSize: fs(14) }]}>
                  {cancelLabel}
                </Text>
              </PressScale>

              <PressScale
                scaleTo={0.96}
                haptic
                outerStyle={{ flex: 1 }}
                onPress={safeConfirm}
                style={[styles.confirmBtn, { backgroundColor: c.danger }]}
              >
                <Text style={[styles.confirmText, { fontSize: fs(14) }]}>{confirmLabel}</Text>
              </PressScale>
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(11, 20, 17, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 352,
  },
  card: {
    width: '100%',
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: space.lg,
    alignItems: 'center',
    gap: space.sm,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  iconOrb: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.extrabold,
    textAlign: 'center',
  },
  message: {
    fontFamily: fonts.regular,
    textAlign: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    width: '100%',
    gap: space.sm,
    marginTop: space.xs,
  },
  cancelBtn: {
    minHeight: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  cancelText: {
    fontFamily: fonts.bold,
  },
  confirmBtn: {
    minHeight: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  confirmText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
  },
});
