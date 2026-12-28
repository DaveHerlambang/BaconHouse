import { Feather } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { DialogCardMotion, PressScale } from '@/components/Motion';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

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
  const { theme, fs } = useTheme();
  const c = theme.colors;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <Pressable style={styles.overlay} onPress={onCancel}>
        <Pressable onPress={(e) => e.stopPropagation?.()} style={styles.cardWrap}>
          <DialogCardMotion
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
            <Text style={[styles.title, { color: c.ink, fontSize: fs(17) }]}>{title}</Text>
            <Text style={[styles.message, { color: c.inkMuted, fontSize: fs(14) }]}>
              {message}
            </Text>

            <View style={styles.btnRow}>
              <PressScale
                scaleTo={0.96}
                outerStyle={{ flex: 1 }}
                onPress={onCancel}
                style={[styles.cancelBtn, { backgroundColor: c.ground }]}
              >
                <Text style={[styles.cancelText, { color: c.ink, fontSize: fs(14) }]}>
                  {cancelLabel}
                </Text>
              </PressScale>

              <PressScale
                scaleTo={0.96}
                outerStyle={{ flex: 1 }}
                onPress={onConfirm}
                style={[styles.confirmBtn, { backgroundColor: c.danger }]}
              >
                <Text style={[styles.confirmText, { fontSize: fs(14) }]}>{confirmLabel}</Text>
              </PressScale>
            </View>
          </DialogCardMotion>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(11, 20, 17, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 348,
  },
  card: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  iconOrb: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  title: {
    fontFamily: fonts.extrabold,
    textAlign: 'center',
  },
  message: {
    fontFamily: fonts.semibold,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 4,
  },
  btnRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cancelText: {
    fontFamily: fonts.extrabold,
  },
  confirmBtn: {
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  confirmText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
  },
});
