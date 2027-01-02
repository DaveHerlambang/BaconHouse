import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AnimatedShake,
  FadeSlideIn,
  PressScale,
} from '@/components/Motion';
import { SmartKeyboardAvoidingView } from '@/components/SmartKeyboardAvoidingView';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

export default function ProfileScreen() {
  const { theme, fs } = useTheme();
  const { t } = useT();
  const c = theme.colors;

  const members = useHouseStore((s) => s.members);
  const activeMemberId = useHouseStore((s) => s.activeMemberId);
  const updateProfilePhoto = useHouseStore((s) => s.updateProfilePhoto);
  const changePassword = useHouseStore((s) => s.changePassword);
  const showToast = useHouseStore((s) => s.showToast);

  const authEmail = useHouseStore((s) => s.authEmail);
  const currentMember = members.find((m) => m.id === activeMemberId) ??
    members[0] ?? {
      id: '',
      name: authEmail.split('@')[0] || 'Keluarga',
      roleId: '',
      roleEn: '',
      initial: (authEmail[0] || 'B').toUpperCase(),
      color: c.headerBg,
      points: 0,
      online: true,
    };

  const [pendingUri, setPendingUri] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [focusedField, setFocusedField] = useState<'old' | 'new' | 'confirm' | null>(null);
  const [passBusy, setPassBusy] = useState(false);
  const [passError, setPassError] = useState('');

  const handlePickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPendingUri(res.assets[0].uri);
    }
  };

  const handleSavePhoto = async () => {
    if (!pendingUri) return;
    setSavingPhoto(true);
    const ok = await updateProfilePhoto(pendingUri);
    setSavingPhoto(false);
    if (!ok) return;
    setPendingUri(null);
    showToast(t.settings.photoUpdated);
  };

  const handleChangePassword = async () => {
    setPassError('');
    if (!oldPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      setPassError(t.settings.passEmptyErr);
      return;
    }
    if (newPassword.length < 8) {
      setPassError(t.settings.passShortErr);
      return;
    }
    if (newPassword === oldPassword) {
      setPassError(t.settings.passSameErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError(t.settings.passMismatchErr);
      return;
    }

    setPassBusy(true);
    const res = await changePassword({ oldPassword, newPassword });
    setPassBusy(false);

    if (!res.ok) {
      setPassError(
        res.errorCode === 'wrong_old'
          ? t.settings.passWrongOldErr
          : res.message || t.settings.passWrongOldErr,
      );
      return;
    }

    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    showToast(t.settings.passUpdatedToast);
  };

  const shownAvatar = pendingUri ?? currentMember.avatarUrl;

  return (
    <SmartKeyboardAvoidingView style={{ flex: 1, backgroundColor: c.ground }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.container}>
          {/* Open-Canvas Modern Hero Avatar (No heavy outer card clutter) */}
          <FadeSlideIn distance={10} style={styles.heroBlock}>
            <PressScale
              scaleTo={0.95}
              onPress={() => void handlePickPhoto()}
              accessibilityRole="button"
              accessibilityLabel={t.settings.pickPhotoBtn}
              style={styles.avatarPress}
            >
              <View
                style={[
                  styles.avatarHalo,
                  {
                    backgroundColor: c.surface,
                    borderColor: pendingUri ? c.primary : 'transparent',
                  },
                ]}
              >
                {shownAvatar ? (
                  <Image source={{ uri: shownAvatar }} style={styles.avatarLarge} />
                ) : (
                  <View style={[styles.avatarFallback, { backgroundColor: currentMember.color }]}>
                    <Text style={styles.avatarInitial}>{currentMember.initial}</Text>
                  </View>
                )}
              </View>
              <View style={[styles.camFab, { backgroundColor: c.headerBg, borderColor: c.ground }]}>
                <Feather name="camera" size={16} color="#FFFFFF" />
              </View>
            </PressScale>

            <Text style={[styles.memberName, { color: c.ink, fontSize: fs(21) }]}>
              {currentMember.name}
            </Text>

            {pendingUri ? (
              <FadeSlideIn distance={6} duration={200} style={styles.previewWrap}>
                <Text style={[styles.previewHint, { color: c.primary, fontSize: fs(13) }]}>
                  {t.settings.previewLabel}
                </Text>
                <View style={styles.previewBtns}>
                  <PressScale
                    scaleTo={0.95}
                    disabled={savingPhoto}
                    onPress={() => setPendingUri(null)}
                    style={[styles.pillGhost, { backgroundColor: c.surface }]}
                  >
                    <Text style={[styles.pillGhostText, { color: c.inkMuted, fontSize: fs(14) }]}>
                      {t.settings.cancelBtn}
                    </Text>
                  </PressScale>
                  <PressScale
                    scaleTo={0.95}
                    disabled={savingPhoto}
                    onPress={() => void handleSavePhoto()}
                    style={[
                      styles.pillPrimary,
                      { backgroundColor: c.primary, opacity: savingPhoto ? 0.75 : 1 },
                    ]}
                  >
                    <Feather name="check" size={16} color={c.primaryText} />
                    <Text style={[styles.pillPrimaryText, { color: c.primaryText, fontSize: fs(14) }]}>
                      {savingPhoto ? t.settings.savingPhotoBtn : t.settings.savePhotoBtn}
                    </Text>
                  </PressScale>
                </View>
              </FadeSlideIn>
            ) : (
              <PressScale
                scaleTo={0.95}
                onPress={() => void handlePickPhoto()}
                style={[styles.editPhotoPill, { backgroundColor: c.surface }]}
              >
                <Feather name="image" size={15} color={c.wordmarkAccent} />
                <Text style={[styles.editPhotoText, { color: c.wordmarkAccent, fontSize: fs(14) }]}>
                  {t.settings.pickPhotoBtn}
                </Text>
              </PressScale>
            )}
          </FadeSlideIn>

          {/* Clean Borderless Elevated Password Card */}
          <FadeSlideIn delay={55} distance={10} style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: c.inkMuted, fontSize: fs(13) }]}>
              {t.settings.changePasswordTitle}
            </Text>

            <View style={[styles.card, { backgroundColor: c.surface }]}>
              <View
                testID="bh-input-shell"
                style={[
                  styles.inputWrap,
                  {
                    backgroundColor: c.ground,
                    borderColor: focusedField === 'old' ? c.wordmarkAccent : 'transparent',
                  },
                ]}
              >
                <Feather name="lock" size={16} color={c.inkMuted} />
                <TextInput
                  value={oldPassword}
                  onChangeText={setOldPassword}
                  onFocus={() => setFocusedField('old')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={!showOld}
                  placeholder={t.settings.oldPasswordPlaceholder}
                  placeholderTextColor={c.inkMuted}
                  style={[styles.input, { color: c.ink, fontSize: fs(15) }]}
                />
                <Pressable onPress={() => setShowOld((v) => !v)} hitSlop={10}>
                  <Feather name={showOld ? 'eye-off' : 'eye'} size={17} color={c.inkMuted} />
                </Pressable>
              </View>

              <View
                testID="bh-input-shell"
                style={[
                  styles.inputWrap,
                  {
                    backgroundColor: c.ground,
                    borderColor: focusedField === 'new' ? c.wordmarkAccent : 'transparent',
                  },
                ]}
              >
                <Feather name="key" size={16} color={c.inkMuted} />
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  onFocus={() => setFocusedField('new')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={!showNew}
                  placeholder={t.settings.newPasswordPlaceholder}
                  placeholderTextColor={c.inkMuted}
                  style={[styles.input, { color: c.ink, fontSize: fs(15) }]}
                />
                <Pressable onPress={() => setShowNew((v) => !v)} hitSlop={10}>
                  <Feather name={showNew ? 'eye-off' : 'eye'} size={17} color={c.inkMuted} />
                </Pressable>
              </View>

              <View
                testID="bh-input-shell"
                style={[
                  styles.inputWrap,
                  {
                    backgroundColor: c.ground,
                    borderColor: focusedField === 'confirm' ? c.wordmarkAccent : 'transparent',
                  },
                ]}
              >
                <Feather name="check-circle" size={16} color={c.inkMuted} />
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onFocus={() => setFocusedField('confirm')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={!showConfirm}
                  onSubmitEditing={() => void handleChangePassword()}
                  placeholder={t.settings.confirmPasswordPlaceholder}
                  placeholderTextColor={c.inkMuted}
                  style={[styles.input, { color: c.ink, fontSize: fs(15) }]}
                />
                <Pressable onPress={() => setShowConfirm((v) => !v)} hitSlop={10}>
                  <Feather name={showConfirm ? 'eye-off' : 'eye'} size={17} color={c.inkMuted} />
                </Pressable>
              </View>

              {passError ? (
                <AnimatedShake triggerKey={passError} style={[styles.errBox, { backgroundColor: c.dangerSoft }]}>
                  <Feather name="alert-circle" size={15} color={c.danger} />
                  <Text style={[styles.errText, { color: c.danger, fontSize: fs(13) }]}>
                    {passError}
                  </Text>
                </AnimatedShake>
              ) : null}

              <PressScale
                scaleTo={0.97}
                haptic
                disabled={passBusy}
                onPress={() => void handleChangePassword()}
                style={[styles.savePassBtn, { backgroundColor: c.primary, opacity: passBusy ? 0.75 : 1 }]}
              >
                <Text style={[styles.savePassText, { color: c.primaryText, fontSize: fs(15) }]}>
                  {passBusy ? t.settings.savingPasswordBtn : t.settings.savePasswordBtn}
                </Text>
              </PressScale>
            </View>
          </FadeSlideIn>
        </View>
      </ScrollView>
    </SmartKeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 96,
  },
  container: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    gap: 24,
  },
  heroBlock: {
    alignItems: 'center',
    gap: 10,
  },
  avatarPress: {
    position: 'relative',
  },
  avatarHalo: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2.5,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  avatarLarge: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarFallback: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    fontSize: 38,
  },
  camFab: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberName: {
    fontFamily: fonts.extrabold,
    letterSpacing: -0.3,
  },
  editPhotoPill: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  editPhotoText: {
    fontFamily: fonts.bold,
  },
  previewWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  previewHint: {
    fontFamily: fonts.bold,
    textAlign: 'center',
  },
  previewBtns: {
    flexDirection: 'row',
    gap: 10,
  },
  pillGhost: {
    minHeight: 42,
    paddingHorizontal: 18,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  pillGhostText: {
    fontFamily: fonts.bold,
  },
  pillPrimary: {
    minHeight: 42,
    paddingHorizontal: 20,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillPrimaryText: {
    fontFamily: fonts.extrabold,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    marginLeft: 6,
  },
  card: {
    borderRadius: 22,
    padding: 18,
    gap: 12,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  inputWrap: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    fontFamily: fonts.semibold,
    paddingVertical: 11,
  },
  errBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errText: {
    fontFamily: fonts.bold,
    flex: 1,
  },
  savePassBtn: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  savePassText: {
    fontFamily: fonts.extrabold,
  },
});
