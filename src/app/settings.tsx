import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  DialogCardMotion,
  FadeSlideIn,
  PressScale,
  PulseDot,
} from '@/components/Motion';
import { TextSizeSlider } from '@/components/TextSizeSlider';
import { APP_NAME, APP_VERSION } from '@/constants/appInfo';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import type { AppearanceMode, LanguageMode, ThemeId } from '@/types/models';

export default function SettingsScreen() {
  const { theme, isDark, fs } = useTheme();
  const { t, lang } = useT();
  const c = theme.colors;

  const members = useHouseStore((s) => s.members);
  const activeMemberId = useHouseStore((s) => s.activeMemberId);
  const languageMode = useHouseStore((s) => s.languageMode);
  const textScalePct = useHouseStore((s) => s.textScalePct);
  const showBacon = useHouseStore((s) => s.showBacon);
  const activeTheme = useHouseStore((s) => s.activeTheme);
  const appearanceMode = useHouseStore((s) => s.appearanceMode);
  const syncStatus = useHouseStore((s) => s.syncStatus);

  const signOut = useHouseStore((s) => s.signOut);
  const showToast = useHouseStore((s) => s.showToast);
  const setLanguageMode = useHouseStore((s) => s.setLanguageMode);
  const setTextScalePct = useHouseStore((s) => s.setTextScalePct);
  const setShowBacon = useHouseStore((s) => s.setShowBacon);
  const setActiveTheme = useHouseStore((s) => s.setActiveTheme);
  const setAppearanceMode = useHouseStore((s) => s.setAppearanceMode);

  const [langModalOpen, setLangModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [appearanceModalOpen, setAppearanceModalOpen] = useState(false);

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

  const languageOptions: Array<{
    key: LanguageMode;
    label: string;
    sub: string;
  }> = [
    {
      key: 'system',
      label: t.settings.langSystem,
      sub: lang === 'en' ? 'Follows phone language' : 'Otomatis ikut bahasa HP',
    },
    {
      key: 'id',
      label: t.settings.langIdFull,
      sub: 'Bahasa Indonesia',
    },
    {
      key: 'en',
      label: t.settings.langEnFull,
      sub: 'English',
    },
  ];

  const themeOptions: Array<{
    id: ThemeId;
    label: string;
    sub: string;
    primary: string;
    accent: string;
  }> = [
    {
      id: 'pandan',
      label: t.settings.themePandan,
      sub: lang === 'en' ? 'Fresh herbal kitchen green' : 'Hijau pandan adem di mata',
      primary: isDark ? '#1E5C51' : '#14453D',
      accent: isDark ? '#EA6A32' : '#C2410C',
    },
    {
      id: 'biru',
      label: t.settings.themeBiru,
      sub: lang === 'en' ? 'Calm ceramic porcelain blue' : 'Biru keramik bersih & tenang',
      primary: isDark ? '#265387' : '#1B3B5F',
      accent: isDark ? '#EA6A32' : '#C2410C',
    },
    {
      id: 'jati',
      label: t.settings.themeJati,
      sub: lang === 'en' ? 'Warm cozy timber brown' : 'Cokelat kayu jati hangat',
      primary: isDark ? '#8A5630' : '#5C3A21',
      accent: isDark ? '#E07B24' : '#B45309',
    },
  ];

  const appearanceOptions: Array<{
    key: AppearanceMode;
    label: string;
    sub: string;
    icon: keyof typeof Feather.glyphMap;
  }> = [
    {
      key: 'system',
      label: t.settings.appearanceSystem,
      sub: lang === 'en' ? 'Follows phone dark mode' : 'Otomatis ikut mode HP',
      icon: 'smartphone',
    },
    {
      key: 'light',
      label: t.settings.appearanceLight,
      sub: lang === 'en' ? 'Bright sunlit kitchen look' : 'Tampilan terang & cerah',
      icon: 'sun',
    },
    {
      key: 'dark',
      label: t.settings.appearanceDark,
      sub: lang === 'en' ? 'Easy on the eyes at night' : 'Adem & nyaman di malam hari',
      icon: 'moon',
    },
  ];

  const activeLangMeta =
    languageOptions.find((opt) => opt.key === languageMode) ?? languageOptions[0];
  const activeThemeMeta =
    themeOptions.find((opt) => opt.id === activeTheme) ?? themeOptions[0];
  const activeAppearanceMeta =
    appearanceOptions.find((opt) => opt.key === appearanceMode) ?? appearanceOptions[0];

  const handleSignOut = async () => {
    await signOut();
    showToast(t.settings.signOutDone);
  };

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: c.ground }}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.container}>
          {/* Modern Borderless Profile Entry -> /profile */}
          <FadeSlideIn distance={8}>
            <PressScale
              scaleTo={0.98}
              onPress={() => router.push('/profile')}
              style={[styles.surfaceCard, styles.profileRow, { backgroundColor: c.surface }]}
            >
              {currentMember.avatarUrl ? (
                <Image source={{ uri: currentMember.avatarUrl }} style={styles.avatarImg} />
              ) : (
                <View style={[styles.avatarFallback, { backgroundColor: currentMember.color }]}>
                  <Text style={styles.avatarInitial}>{currentMember.initial}</Text>
                </View>
              )}

              <View style={{ flex: 1 }}>
                <Text style={[styles.profileName, { color: c.ink, fontSize: fs(17) }]}>
                  {currentMember.name}
                </Text>
                <Text style={[styles.profileSub, { color: c.inkMuted, fontSize: fs(13) }]}>
                  {t.settings.profileSubtitle}
                </Text>
              </View>

              <View style={[styles.chevCircle, { backgroundColor: c.ground }]}>
                <Feather name="chevron-right" size={18} color={c.inkMuted} />
              </View>
            </PressScale>
          </FadeSlideIn>

          {/* Clean Single-Row Preferences Card */}
          <FadeSlideIn delay={45} distance={8}>
            <View style={[styles.surfaceCard, { backgroundColor: c.surface }]}>
              {/* 1-Row Language Selector -> Opens Modal */}
              <Pressable
                onPress={() => setLangModalOpen(true)}
                style={({ pressed }) => [
                  styles.row,
                  pressed ? { backgroundColor: c.surfaceMuted } : undefined,
                ]}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.iconTint, { backgroundColor: c.surfaceMuted }]}>
                    <Feather name="globe" size={16} color={c.wordmarkAccent} />
                  </View>
                  <Text style={[styles.rowLabel, { color: c.ink, fontSize: fs(15) }]}>
                    {t.settings.languageLabel}
                  </Text>
                </View>

                <View style={styles.rowValueRight}>
                  <Text style={[styles.rowValueText, { color: c.inkMuted, fontSize: fs(14) }]}>
                    {activeLangMeta.label}
                  </Text>
                  <Feather name="chevron-right" size={17} color={c.inkMuted} />
                </View>
              </Pressable>

              <View style={[styles.divider, { backgroundColor: c.surfaceMuted }]} />

              {/* 1-Row Theme Selector -> Opens Modal */}
              <Pressable
                onPress={() => setThemeModalOpen(true)}
                style={({ pressed }) => [
                  styles.row,
                  pressed ? { backgroundColor: c.surfaceMuted } : undefined,
                ]}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.iconTint, { backgroundColor: c.surfaceMuted }]}>
                    <Feather name="droplet" size={16} color={c.wordmarkAccent} />
                  </View>
                  <Text style={[styles.rowLabel, { color: c.ink, fontSize: fs(15) }]}>
                    {t.settings.themeLabel}
                  </Text>
                </View>

                <View style={styles.rowValueRight}>
                  <View
                    style={[
                      styles.inlineSwatch,
                      { backgroundColor: activeThemeMeta.primary },
                    ]}
                  />
                  <Text style={[styles.rowValueText, { color: c.inkMuted, fontSize: fs(14) }]}>
                    {activeThemeMeta.label}
                  </Text>
                  <Feather name="chevron-right" size={17} color={c.inkMuted} />
                </View>
              </Pressable>

              <View style={[styles.divider, { backgroundColor: c.surfaceMuted }]} />

              {/* 1-Row Appearance (Light / Dark / System) Selector -> Opens Modal */}
              <Pressable
                onPress={() => setAppearanceModalOpen(true)}
                style={({ pressed }) => [
                  styles.row,
                  pressed ? { backgroundColor: c.surfaceMuted } : undefined,
                ]}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.iconTint, { backgroundColor: c.surfaceMuted }]}>
                    <Feather name={isDark ? 'moon' : 'sun'} size={16} color={c.wordmarkAccent} />
                  </View>
                  <Text style={[styles.rowLabel, { color: c.ink, fontSize: fs(15) }]}>
                    {t.settings.appearanceLabel}
                  </Text>
                </View>

                <View style={styles.rowValueRight}>
                  <Text style={[styles.rowValueText, { color: c.inkMuted, fontSize: fs(14) }]}>
                    {activeAppearanceMeta.label}
                  </Text>
                  <Feather name="chevron-right" size={17} color={c.inkMuted} />
                </View>
              </Pressable>

              <View style={[styles.divider, { backgroundColor: c.surfaceMuted }]} />

              {/* Text Size +0% to +25% Interactive Slider */}
              <View style={styles.sliderSection}>
                <View style={styles.sliderHeaderRow}>
                  <View style={styles.rowLeft}>
                    <View style={[styles.iconTint, { backgroundColor: c.surfaceMuted }]}>
                      <Feather name="type" size={16} color={c.wordmarkAccent} />
                    </View>
                    <Text style={[styles.rowLabel, { color: c.ink, fontSize: fs(15) }]}>
                      {t.settings.largeTextTitle}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.pctBadge,
                      { backgroundColor: textScalePct > 0 ? c.headerBg : c.ground },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pctBadgeText,
                        { color: textScalePct > 0 ? c.headerText : c.inkMuted },
                      ]}
                    >
                      +{textScalePct}%
                    </Text>
                  </View>
                </View>

                <TextSizeSlider value={textScalePct} onChange={setTextScalePct} />
              </View>

              <View style={[styles.divider, { backgroundColor: c.surfaceMuted }]} />

              {/* Mascot Switch */}
              <View style={styles.row}>
                <View style={styles.rowLeft}>
                  <View style={[styles.iconTint, { backgroundColor: c.surfaceMuted }]}>
                    <Feather name="smile" size={16} color={c.wordmarkAccent} />
                  </View>
                  <Text style={[styles.rowLabel, { color: c.ink, fontSize: fs(15) }]}>
                    {t.settings.mascotTitle}
                  </Text>
                </View>
                <Switch
                  value={showBacon}
                  onValueChange={setShowBacon}
                  trackColor={{ false: c.border, true: c.headerBg }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={[styles.divider, { backgroundColor: c.surfaceMuted }]} />

              {/* Sync Row */}
              <View style={styles.row}>
                <View style={styles.rowLeft}>
                  <View style={[styles.iconTint, { backgroundColor: c.surfaceMuted }]}>
                    <Feather name="cloud" size={16} color={c.wordmarkAccent} />
                  </View>
                  <Text style={[styles.rowLabel, { color: c.ink, fontSize: fs(15) }]}>
                    {t.settings.syncLabel}
                  </Text>
                </View>
                <View style={styles.syncInline}>
                  <PulseDot
                    color={syncStatus === 'connected' ? c.ready : c.points}
                    size={8}
                    active={syncStatus === 'connected'}
                  />
                  <Text style={[styles.syncText, { color: c.inkMuted, fontSize: fs(13) }]}>
                    {syncStatus === 'connected' ? t.settings.syncConnected : t.settings.syncLocal}
                  </Text>
                </View>
              </View>
            </View>
          </FadeSlideIn>

          {/* Quiet Modern Sign Out Row */}
          <FadeSlideIn delay={85} distance={8}>
            <PressScale
              scaleTo={0.98}
              onPress={() => void handleSignOut()}
              style={[styles.surfaceCard, styles.signOutRow, { backgroundColor: c.surface }]}
            >
              <Feather name="log-out" size={16} color={c.danger} />
              <Text style={[styles.signOutText, { color: c.danger, fontSize: fs(15) }]}>
                {t.settings.signOutBtn}
              </Text>
            </PressScale>
          </FadeSlideIn>

          {/* Subtle SemVer Footer (auto-synced with app.json & package.json) */}
          <View style={styles.versionFooter}>
            <Text style={[styles.versionText, { color: c.inkMuted, fontSize: fs(12) }]}>
              {APP_NAME} v{APP_VERSION}
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Language Picker Modal */}
      <Modal
        visible={langModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLangModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setLangModalOpen(false)}>
          <Pressable onPress={() => {}} style={styles.modalPressGuard}>
            <DialogCardMotion style={[styles.modalSheet, { backgroundColor: c.surface }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: c.ink, fontSize: fs(18) }]}>
                  {t.settings.languageLabel}
                </Text>
                <PressScale
                  scaleTo={0.9}
                  onPress={() => setLangModalOpen(false)}
                  hitSlop={10}
                  style={[styles.modalCloseBtn, { backgroundColor: c.ground }]}
                >
                  <Feather name="x" size={18} color={c.ink} />
                </PressScale>
              </View>

              <View style={styles.modalOptionsList}>
                {languageOptions.map((opt) => {
                  const selected = languageMode === opt.key;
                  return (
                    <PressScale
                      key={opt.key}
                      scaleTo={0.98}
                      onPress={() => {
                        setLanguageMode(opt.key);
                        setLangModalOpen(false);
                      }}
                      style={[
                        styles.modalOptionRow,
                        {
                          backgroundColor: selected ? c.surfaceMuted : c.ground,
                          borderColor: selected ? c.headerBg : 'transparent',
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.modalOptionTitle, { color: c.ink, fontSize: fs(15) }]}>
                          {opt.label}
                        </Text>
                        <Text style={[styles.modalOptionSub, { color: c.inkMuted, fontSize: fs(12) }]}>
                          {opt.sub}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.radioCircle,
                          {
                            backgroundColor: selected ? c.headerBg : 'transparent',
                            borderColor: selected ? c.headerBg : c.border,
                          },
                        ]}
                      >
                        {selected ? <Feather name="check" size={13} color="#FFFFFF" /> : null}
                      </View>
                    </PressScale>
                  );
                })}
              </View>
            </DialogCardMotion>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Theme Picker Modal */}
      <Modal
        visible={themeModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setThemeModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setThemeModalOpen(false)}>
          <Pressable onPress={() => {}} style={styles.modalPressGuard}>
            <DialogCardMotion style={[styles.modalSheet, { backgroundColor: c.surface }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: c.ink, fontSize: fs(18) }]}>
                  {t.settings.themeLabel}
                </Text>
                <PressScale
                  scaleTo={0.9}
                  onPress={() => setThemeModalOpen(false)}
                  hitSlop={10}
                  style={[styles.modalCloseBtn, { backgroundColor: c.ground }]}
                >
                  <Feather name="x" size={18} color={c.ink} />
                </PressScale>
              </View>

              <View style={styles.modalOptionsList}>
                {themeOptions.map((opt) => {
                  const selected = activeTheme === opt.id;
                  return (
                    <PressScale
                      key={opt.id}
                      scaleTo={0.98}
                      onPress={() => {
                        setActiveTheme(opt.id);
                        setThemeModalOpen(false);
                      }}
                      style={[
                        styles.modalOptionRow,
                        {
                          backgroundColor: selected ? c.surfaceMuted : c.ground,
                          borderColor: selected ? opt.primary : 'transparent',
                        },
                      ]}
                    >
                      <View style={[styles.themeSwatchPill, { backgroundColor: opt.primary }]}>
                        <View style={[styles.themeSwatchAccent, { backgroundColor: opt.accent }]} />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={[styles.modalOptionTitle, { color: c.ink, fontSize: fs(15) }]}>
                          {opt.label}
                        </Text>
                        <Text style={[styles.modalOptionSub, { color: c.inkMuted, fontSize: fs(12) }]}>
                          {opt.sub}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.radioCircle,
                          {
                            backgroundColor: selected ? opt.primary : 'transparent',
                            borderColor: selected ? opt.primary : c.border,
                          },
                        ]}
                      >
                        {selected ? <Feather name="check" size={13} color="#FFFFFF" /> : null}
                      </View>
                    </PressScale>
                  );
                })}
              </View>
            </DialogCardMotion>
          </Pressable>
        </Pressable>
      </Modal>
      {/* Appearance (Light / Dark / System) Picker Modal */}
      <Modal
        visible={appearanceModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAppearanceModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setAppearanceModalOpen(false)}>
          <Pressable onPress={() => {}} style={styles.modalPressGuard}>
            <DialogCardMotion style={[styles.modalSheet, { backgroundColor: c.surface }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: c.ink, fontSize: fs(18) }]}>
                  {t.settings.appearanceLabel}
                </Text>
                <PressScale
                  scaleTo={0.9}
                  onPress={() => setAppearanceModalOpen(false)}
                  hitSlop={10}
                  style={[styles.modalCloseBtn, { backgroundColor: c.ground }]}
                >
                  <Feather name="x" size={18} color={c.ink} />
                </PressScale>
              </View>

              <View style={styles.modalOptionsList}>
                {appearanceOptions.map((opt) => {
                  const selected = appearanceMode === opt.key;
                  return (
                    <PressScale
                      key={opt.key}
                      scaleTo={0.98}
                      onPress={() => {
                        setAppearanceMode(opt.key);
                        setAppearanceModalOpen(false);
                      }}
                      style={[
                        styles.modalOptionRow,
                        {
                          backgroundColor: selected ? c.surfaceMuted : c.ground,
                          borderColor: selected ? c.headerBg : 'transparent',
                        },
                      ]}
                    >
                      <View style={[styles.iconTint, { backgroundColor: c.surface }]}>
                        <Feather name={opt.icon} size={17} color={c.wordmarkAccent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.modalOptionTitle, { color: c.ink, fontSize: fs(15) }]}>
                          {opt.label}
                        </Text>
                        <Text style={[styles.modalOptionSub, { color: c.inkMuted, fontSize: fs(12) }]}>
                          {opt.sub}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.radioCircle,
                          {
                            backgroundColor: selected ? c.headerBg : 'transparent',
                            borderColor: selected ? c.headerBg : c.border,
                          },
                        ]}
                      >
                        {selected ? <Feather name="check" size={13} color="#FFFFFF" /> : null}
                      </View>
                    </PressScale>
                  );
                })}
              </View>
            </DialogCardMotion>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 96,
  },
  container: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    gap: 14,
  },
  surfaceCard: {
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
  },
  avatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    fontSize: 20,
  },
  profileName: {
    fontFamily: fonts.extrabold,
  },
  profileSub: {
    fontFamily: fonts.semibold,
    marginTop: 2,
  },
  chevCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: 58,
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flexShrink: 1,
  },
  rowValueRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  rowValueText: {
    fontFamily: fonts.bold,
  },
  inlineSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  iconTint: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    fontFamily: fonts.bold,
    flexShrink: 1,
  },
  divider: {
    height: 1,
    marginLeft: 60,
  },
  sliderSection: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  sliderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pctBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pctBadgeText: {
    fontFamily: fonts.extrabold,
    fontSize: 12,
  },
  syncInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  syncText: {
    fontFamily: fonts.semibold,
  },
  signOutRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutText: {
    fontFamily: fonts.extrabold,
  },
  versionFooter: {
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 6,
  },
  versionText: {
    fontFamily: fonts.bold,
    opacity: 0.72,
    letterSpacing: 0.2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(14, 36, 30, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalPressGuard: {
    width: '100%',
    maxWidth: 400,
  },
  modalSheet: {
    width: '100%',
    borderRadius: 24,
    padding: 20,
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontFamily: fonts.extrabold,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOptionsList: {
    gap: 10,
  },
  modalOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 2,
  },
  modalOptionTitle: {
    fontFamily: fonts.extrabold,
  },
  modalOptionSub: {
    fontFamily: fonts.semibold,
    marginTop: 1,
  },
  themeSwatchPill: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: 4,
  },
  themeSwatchAccent: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
