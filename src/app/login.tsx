import { Feather } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Defs,
  G,
  Line,
  LinearGradient,
  Pattern,
  Polygon,
  Rect,
  Stop,
} from 'react-native-svg';
import { BrandWordmark } from '@/components/BrandMark';
import {
  AnimatedShake,
  DialogCardMotion,
  FadeInImage,
  PressScale,
} from '@/components/Motion';
import { SmartKeyboardAvoidingView } from '@/components/SmartKeyboardAvoidingView';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

const familyPortrait = require('../../assets/images/family-portrait.png');

function LoginBackdrop({ accentBg, isDark }: { accentBg: string; isDark: boolean }) {
  return (
    <View pointerEvents="none" style={styles.backdropWrap}>
      <Svg width="100%" height="100%" viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="upperWall" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={isDark ? '#0D1513' : '#F6EFE2'} />
            <Stop offset="55%" stopColor={isDark ? '#121D1A' : '#EEF2EB'} />
            <Stop offset="100%" stopColor={isDark ? '#172622' : '#E1EBE4'} />
          </LinearGradient>
          <LinearGradient id="sunBeam" x1="0" y1="0" x2="1" y2="1">
            <Stop
              offset="0%"
              stopColor={isDark ? '#F59E0B' : '#FFFDF5'}
              stopOpacity={isDark ? '0.11' : '0.72'}
            />
            <Stop offset="100%" stopColor={isDark ? '#F59E0B' : '#FFFDF5'} stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="lowerPanel" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={accentBg} stopOpacity={isDark ? '0.45' : '0.94'} />
            <Stop offset="100%" stopColor={isDark ? '#070D0B' : '#0E2D27'} stopOpacity="0.98" />
          </LinearGradient>
          <Pattern id="pixelDots" width="24" height="24" patternUnits="userSpaceOnUse">
            <Rect
              x="2"
              y="2"
              width="3"
              height="3"
              fill={isDark ? '#FFFFFF' : accentBg}
              fillOpacity={isDark ? '0.05' : '0.06'}
            />
          </Pattern>
          <Pattern id="wainscotPlanks" width="44" height="400" patternUnits="userSpaceOnUse">
            <Line x1="0" y1="0" x2="0" y2="400" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="2" />
            <Line x1="22" y1="0" x2="22" y2="400" stroke="#000000" strokeOpacity="0.14" strokeWidth="1" />
          </Pattern>
        </Defs>

        <Rect x="0" y="0" width="1200" height="540" fill="url(#upperWall)" />
        <Rect x="0" y="0" width="1200" height="540" fill="url(#pixelDots)" />

        <Polygon points="0,0 440,0 760,540 160,540" fill="url(#sunBeam)" />
        <Polygon points="520,0 640,0 920,540 800,540" fill="url(#sunBeam)" opacity="0.45" />

        <G fill={isDark ? '#F59E0B' : '#C2410C'} fillOpacity={isDark ? '0.26' : '0.16'}>
          <Rect x="112" y="132" width="6" height="6" />
          <Rect x="106" y="138" width="6" height="6" />
          <Rect x="118" y="138" width="6" height="6" />
          <Rect x="112" y="144" width="6" height="6" />
        </G>
        <G fill={isDark ? '#4ADEB0' : accentBg} fillOpacity={isDark ? '0.2' : '0.14'}>
          <Rect x="1058" y="186" width="6" height="6" />
          <Rect x="1052" y="192" width="6" height="6" />
          <Rect x="1064" y="192" width="6" height="6" />
          <Rect x="1058" y="198" width="6" height="6" />
        </G>
        <G fill="#C99660" fillOpacity="0.22">
          <Rect x="192" y="294" width="5" height="5" />
          <Rect x="1012" y="340" width="5" height="5" />
          <Rect x="944" y="122" width="5" height="5" />
        </G>

        <Rect x="0" y="534" width="1200" height="366" fill="url(#lowerPanel)" />
        <Rect x="0" y="534" width="1200" height="366" fill="url(#wainscotPlanks)" />

        <Rect x="0" y="520" width="1200" height="10" fill={isDark ? '#5C442B' : '#D8BA92'} />
        <Rect x="0" y="530" width="1200" height="5" fill={isDark ? '#3E2D1B' : '#B58E61'} />
        <Rect x="0" y="535" width="1200" height="3" fill="#0B201C" fillOpacity="0.32" />
      </Svg>
    </View>
  );
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { theme, isDark, fs } = useTheme();
  const { t } = useT();
  const c = theme.colors;

  const signIn = useHouseStore((s) => s.signIn);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    if (!email.trim() || !password.trim()) {
      setError(t.auth.errorEmpty);
      return;
    }

    setBusy(true);
    const res = await signIn(email, password);
    setBusy(false);

    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: isDark ? c.ground : '#F3EEE4' }]}>
      <LoginBackdrop accentBg={c.headerBg} isDark={isDark} />

      <SmartKeyboardAvoidingView style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: Math.max(insets.top, 20) + 10,
              paddingBottom: Math.max(insets.bottom, 24) + 18,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.container}>
            <DialogCardMotion
              style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
            >
              <View style={styles.portraitOuter}>
                <View style={[styles.portraitWrap, { borderColor: c.border }]}>
                  <FadeInImage
                    source={familyPortrait}
                    style={[
                      styles.portraitImg,
                      Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as object) : undefined,
                    ]}
                    resizeMode="cover"
                  />
                </View>
              </View>

              <View style={styles.formBody}>
                <View style={styles.brandRow}>
                  <BrandWordmark fontSize={fs(25)} />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: c.ink, fontSize: fs(14) }]}>
                    {t.auth.emailLabel}
                  </Text>
                  <TextInput
                    testID="bh-input-field"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder={t.auth.emailPlaceholder}
                    placeholderTextColor={c.inkMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: c.ground,
                        borderColor: c.borderControl,
                        color: c.ink,
                        fontSize: Platform.OS === 'web' ? Math.max(fs(15), 16) : fs(15),
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: c.ink, fontSize: fs(14) }]}>
                    {t.auth.passwordLabel}
                  </Text>
                  <View
                    testID="bh-input-shell"
                    style={[
                      styles.passwordRow,
                      { backgroundColor: c.ground, borderColor: c.borderControl },
                    ]}
                  >
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      onSubmitEditing={() => void handleSubmit()}
                      placeholder={t.auth.passwordPlaceholder}
                      placeholderTextColor={c.inkMuted}
                      style={[
                        styles.passwordInput,
                        {
                          color: c.ink,
                          fontSize: Platform.OS === 'web' ? Math.max(fs(15), 16) : fs(15),
                        },
                      ]}
                    />
                    <Pressable
                      onPress={() => setShowPassword((v) => !v)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel="Toggle password visibility"
                      style={styles.eyeBtn}
                    >
                      <Feather
                        name={showPassword ? 'eye-off' : 'eye'}
                        size={18}
                        color={c.inkMuted}
                      />
                    </Pressable>
                  </View>
                </View>

                {error ? (
                  <AnimatedShake
                    triggerKey={error}
                    style={[styles.errorBox, { backgroundColor: c.dangerSoft }]}
                  >
                    <Feather name="alert-circle" size={16} color={c.danger} />
                    <Text style={[styles.errorText, { color: c.danger, fontSize: fs(13) }]}>
                      {error}
                    </Text>
                  </AnimatedShake>
                ) : null}

                <PressScale
                  disabled={busy}
                  scaleTo={0.97}
                  onPress={() => void handleSubmit()}
                  style={[
                    styles.submitBtn,
                    { backgroundColor: c.primary, opacity: busy ? 0.7 : 1 },
                  ]}
                >
                  <Text style={[styles.submitText, { color: c.primaryText, fontSize: fs(15) }]}>
                    {busy ? t.auth.loadingBtn : t.auth.signInBtn}
                  </Text>
                  <Feather name="arrow-right" size={17} color={c.primaryText} />
                </PressScale>
              </View>
            </DialogCardMotion>
          </View>
        </ScrollView>
      </SmartKeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  backdropWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  scroll: {
    paddingHorizontal: 18,
    flexGrow: 1,
    justifyContent: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 446,
    alignSelf: 'center',
  },
  card: {
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#0A201B',
    shadowOpacity: 0.18,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  portraitOuter: {
    padding: 10,
    paddingBottom: 0,
  },
  portraitWrap: {
    width: '100%',
    aspectRatio: 3 / 2,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#1B1612',
    borderWidth: 1,
  },
  portraitImg: {
    width: '100%',
    height: '100%',
  },
  formBody: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 22,
    gap: 14,
  },
  brandRow: {
    alignItems: 'center',
    marginBottom: 2,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontFamily: fonts.bold,
  },
  input: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: fonts.semibold,
  },
  passwordRow: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  passwordInput: {
    flex: 1,
    minHeight: 48,
    fontFamily: fonts.semibold,
  },
  eyeBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    borderRadius: 12,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    fontFamily: fonts.bold,
    flex: 1,
  },
  submitBtn: {
    minHeight: 52,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 4,
  },
  submitText: {
    fontFamily: fonts.extrabold,
  },
});
